package com.zhanghanwen.epidemicchain.auth.controller;

import com.zhanghanwen.epidemicchain.auth.dto.LoginRequest;
import com.zhanghanwen.epidemicchain.auth.dto.LoginResponse;
import com.zhanghanwen.epidemicchain.auth.dto.LogoutResponse;
import com.zhanghanwen.epidemicchain.auth.security.BearerTokenResolver;
import com.zhanghanwen.epidemicchain.auth.service.AuthService;
import com.zhanghanwen.epidemicchain.common.api.Result;
import com.zhanghanwen.epidemicchain.common.exception.AuthException;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * 模块1只暴露文档定义的 login 和 logout 两个接口。
 */
@RestController
@RequestMapping("/api/auth")
@RequiredArgsConstructor
public class AuthController {

    private final AuthService authService;
    private final BearerTokenResolver bearerTokenResolver;

    @PostMapping("/login")
    public Result<LoginResponse> login(@RequestBody LoginRequest request) {
        return Result.success(authService.login(request));
    }

    @PostMapping("/logout")
    public Result<LogoutResponse> logout(
            @RequestHeader(value = "Authorization", required = false) String authorization
    ) {
        String token = bearerTokenResolver.resolve(authorization);
        if (token == null) {
            throw new AuthException(AuthException.UNAUTHENTICATED, "未登录或登录已失效");
        }
        return Result.success(new LogoutResponse(authService.logout(token)));
    }
}
