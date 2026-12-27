package com.zhanghanwen.epidemicchain.auth.service;

import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.zhanghanwen.epidemicchain.auth.dto.LoginRequest;
import com.zhanghanwen.epidemicchain.auth.dto.LoginResponse;
import com.zhanghanwen.epidemicchain.auth.entity.SysUser;
import com.zhanghanwen.epidemicchain.auth.mapper.SysUserMapper;
import com.zhanghanwen.epidemicchain.auth.security.JwtClaims;
import com.zhanghanwen.epidemicchain.auth.security.JwtService;
import com.zhanghanwen.epidemicchain.auth.security.LoginUser;
import com.zhanghanwen.epidemicchain.auth.security.SecurityUtils;
import com.zhanghanwen.epidemicchain.auth.security.TokenBlacklistService;
import com.zhanghanwen.epidemicchain.common.exception.AuthException;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.InternalAuthenticationServiceException;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.AuthenticationException;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.regex.Pattern;

/**
 * 登录认证器的业务编排：格式校验 → 认证 → JWT → 最近登录时间 → 审计。
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class AuthService {

    /**
     * 课程密码格式：8—64 位，至少包含一个字母和一个数字。规则在需求中未细化，后续可配置化。
     */
    private static final Pattern PASSWORD_PATTERN = Pattern.compile("^(?=.*[A-Za-z])(?=.*\\d).{8,64}$");

    private final AuthenticationManager authenticationManager;
    private final JwtService jwtService;
    private final SysUserMapper sysUserMapper;
    private final TokenBlacklistService tokenBlacklistService;
    private final AuditService auditService;

    @Transactional
    public LoginResponse login(LoginRequest request) {
        String username = request == null ? null : request.username();
        String password = request == null ? null : request.password();

        if (password == null || !PASSWORD_PATTERN.matcher(password).matches()) {
            recordLoginFailureQuietly(username);
            throw new AuthException(AuthException.PASSWORD_FORMAT, "密码格式错误");
        }
        if (username == null || username.isBlank()) {
            recordLoginFailureQuietly(username);
            throw new AuthException(AuthException.BAD_CREDENTIALS, "用户名或密码错误");
        }

        Authentication authentication;
        try {
            authentication = authenticationManager.authenticate(
                    new UsernamePasswordAuthenticationToken(username, password)
            );
        } catch (InternalAuthenticationServiceException exception) {
            log.error("Authentication service failed for username={}", username, exception);
            throw new IllegalStateException("认证服务异常", exception);
        } catch (AuthenticationException exception) {
            recordLoginFailureQuietly(username);
            // 不区分“用户不存在”和“密码错误”，也不区分停用/锁定等账号状态，避免泄露账号存在性。
            throw new AuthException(AuthException.BAD_CREDENTIALS, "用户名或密码错误");
        }

        LoginUser loginUser = (LoginUser) authentication.getPrincipal();
        JwtService.IssuedToken issuedToken = jwtService.issue(loginUser);

        LocalDateTime now = LocalDateTime.now();
        sysUserMapper.update(
                null,
                Wrappers.<SysUser>lambdaUpdate()
                        .eq(SysUser::getId, loginUser.getId())
                        .set(SysUser::getLastLoginAt, now)
                        .set(SysUser::getUpdatedAt, now)
        );
        auditService.recordLoginSuccess(loginUser.getId(), loginUser.getUsername());

        return new LoginResponse(
                issuedToken.value(),
                loginUser.getId(),
                loginUser.getUsername(),
                loginUser.getRoleCode(),
                loginUser.getDataScope()
        );
    }

    public boolean logout(String token) {
        JwtClaims claims = jwtService.parseToken(token);
        LoginUser currentUser = SecurityUtils.currentUser();
        if (claims.userId() != currentUser.getId()) {
            throw new AuthException(AuthException.UNAUTHENTICATED, "未登录或登录已失效");
        }

        tokenBlacklistService.revoke(claims.jti(), claims.expiresAt());
        auditService.recordLogoutSuccess(currentUser.getId(), currentUser.getUsername());
        SecurityContextHolder.clearContext();
        return true;
    }

    private void recordLoginFailureQuietly(String username) {
        try {
            Long userId = null;
            if (username != null && !username.isBlank()) {
                SysUser user = sysUserMapper.selectOne(
                        Wrappers.<SysUser>lambdaQuery().eq(SysUser::getUsername, username)
                );
                if (user != null) {
                    userId = user.getId();
                }
            }
            auditService.recordLoginFailure(userId, username);
        } catch (Exception auditException) {
            // 审计失败不应覆盖原业务异常；记录告警但不把密码、token 写入日志。
            log.warn("Failed to write login failure audit record: {}", auditException.getClass().getSimpleName());
        }
    }
}
