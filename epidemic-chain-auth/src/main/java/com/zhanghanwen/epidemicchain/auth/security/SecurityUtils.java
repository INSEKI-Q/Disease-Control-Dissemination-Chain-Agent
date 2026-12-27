package com.zhanghanwen.epidemicchain.auth.security;

import com.zhanghanwen.epidemicchain.common.exception.AuthException;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;

/**
 * 当前登录用户读取工具，供其他模块做权限/数据范围判断时使用。
 */
public final class SecurityUtils {

    private SecurityUtils() {
    }

    public static LoginUser currentUser() {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        if (authentication == null
                || !authentication.isAuthenticated()
                || !(authentication.getPrincipal() instanceof LoginUser user)) {
            throw new AuthException(AuthException.UNAUTHENTICATED, "未登录或登录已失效");
        }
        return user;
    }
}
