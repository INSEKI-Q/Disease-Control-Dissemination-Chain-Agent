package com.zhanghanwen.epidemicchain.usermgmt.dto;

import java.time.LocalDateTime;
import java.util.List;

/**
 * 用户与权限管理页的一次性总览。只返回账号和授权元数据，不返回密码哈希、手机号密文等敏感字段。
 */
public record UserOverviewResponse(
        List<UserItem> users,
        List<RoleItem> roles
) {

    public record UserItem(
            Long id,
            String username,
            String realName,
            String orgCode,
            String regionCode,
            String status,
            LocalDateTime lastLoginAt,
            LocalDateTime createdAt,
            List<String> roleCodes,
            List<String> permissions,
            List<String> dataScopes
    ) {
    }

    public record RoleItem(
            String roleCode,
            List<String> permissions,
            long userCount
    ) {
    }
}
