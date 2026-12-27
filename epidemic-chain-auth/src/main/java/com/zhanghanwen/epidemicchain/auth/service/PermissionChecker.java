package com.zhanghanwen.epidemicchain.auth.service;

import com.zhanghanwen.epidemicchain.auth.security.LoginUser;
import com.zhanghanwen.epidemicchain.auth.security.SecurityUtils;
import com.zhanghanwen.epidemicchain.common.exception.AuthException;
import org.springframework.stereotype.Service;

/**
 * 权限校验器的编程式入口。Controller/Service 也可以使用 @PreAuthorize("hasAuthority('权限码')")。
 */
@Service
public class PermissionChecker {

    public boolean hasPermission(String permissionCode) {
        if (permissionCode == null || permissionCode.isBlank()) {
            return false;
        }
        LoginUser user = SecurityUtils.currentUser();
        return user.getPermissions().contains(permissionCode);
    }

    public void requirePermission(String permissionCode) {
        if (!hasPermission(permissionCode)) {
            throw new AuthException(AuthException.FORBIDDEN, "无权限");
        }
    }
}
