package com.zhanghanwen.epidemicchain.auth.service;

import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.zhanghanwen.epidemicchain.auth.entity.SysUser;
import com.zhanghanwen.epidemicchain.auth.entity.UserPermission;
import com.zhanghanwen.epidemicchain.auth.mapper.SysUserMapper;
import com.zhanghanwen.epidemicchain.auth.mapper.UserPermissionMapper;
import com.zhanghanwen.epidemicchain.auth.security.LoginUser;
import com.zhanghanwen.epidemicchain.common.exception.AuthException;
import lombok.RequiredArgsConstructor;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.security.core.userdetails.UsernameNotFoundException;
import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;

/**
 * 登录认证器的数据加载部分：sys_user + user_permission。
 */
@Service
@RequiredArgsConstructor
public class LoginUserDetailsService implements UserDetailsService {

    private final SysUserMapper sysUserMapper;
    private final UserPermissionMapper userPermissionMapper;

    @Override
    public UserDetails loadUserByUsername(String username) throws UsernameNotFoundException {
        if (username == null || username.isBlank()) {
            throw new UsernameNotFoundException("用户名或密码错误");
        }
        SysUser user = sysUserMapper.selectOne(
                Wrappers.<SysUser>lambdaQuery()
                        .eq(SysUser::getUsername, username)
        );
        if (user == null) {
            throw new UsernameNotFoundException("用户名或密码错误");
        }
        return buildLoginUser(user, loadActivePermissions(user.getId()), false);
    }

    /**
     * 每个请求由 JWT 过滤器调用：重新读取账号状态和权限，避免旧 token 使用旧权限。
     */
    public LoginUser loadUserById(Long userId) {
        if (userId == null) {
            throw invalidSession();
        }
        SysUser user = sysUserMapper.selectById(userId);
        if (user == null || !"ACTIVE".equals(user.getStatus())) {
            throw invalidSession();
        }
        LoginUser loginUser = buildLoginUser(user, loadActivePermissions(userId), true);
        if (loginUser.getPermissions().isEmpty()) {
            throw invalidSession();
        }
        return loginUser;
    }

    private List<UserPermission> loadActivePermissions(Long userId) {
        return userPermissionMapper.selectList(
                Wrappers.<UserPermission>lambdaQuery()
                        .eq(UserPermission::getUserId, userId)
                        .eq(UserPermission::getStatus, "ACTIVE")
                        .orderByAsc(UserPermission::getId)
        );
    }

    private LoginUser buildLoginUser(
            SysUser user,
            List<UserPermission> permissions,
            boolean forAuthenticatedRequest
    ) {
        if (permissions.isEmpty()) {
            if (forAuthenticatedRequest) {
                throw invalidSession();
            }
            throw new UsernameNotFoundException("用户名或密码错误");
        }

        String roleCode = permissions.get(0).getRoleCode();
        String dataScope = resolveDataScope(permissions);

        Set<String> codes = new LinkedHashSet<>();
        for (UserPermission permission : permissions) {
            if (permission.getPermissionCode() != null && !permission.getPermissionCode().isBlank()) {
                codes.add(permission.getPermissionCode());
            }
        }

        return new LoginUser(
                user.getId(),
                user.getUsername(),
                user.getPasswordHash(),
                user.getRealName(),
                user.getOrgCode(),
                user.getRegionCode(),
                user.getStatus(),
                roleCode,
                dataScope,
                new ArrayList<>(codes)
        );
    }

    /**
     * 当前登录接口返回单个 dataScope。权限行中的数据范围相同时返回该值；
     * 如果存在“全部/ALL”，优先返回“全部”，否则返回第一条有效范围。
     */
    private String resolveDataScope(List<UserPermission> permissions) {
        String first = null;
        for (UserPermission permission : permissions) {
            String scope = permission.getDataScope();
            if (scope == null || scope.isBlank()) {
                continue;
            }
            String normalized = scope.trim();
            if ("全部".equals(normalized) || "ALL".equalsIgnoreCase(normalized)) {
                return "全部";
            }
            if (first == null) {
                first = normalized;
            }
        }
        return first;
    }

    private AuthException invalidSession() {
        return new AuthException(AuthException.UNAUTHENTICATED, "未登录或登录已失效");
    }
}
