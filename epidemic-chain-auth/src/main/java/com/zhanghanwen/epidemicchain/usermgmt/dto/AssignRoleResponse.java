package com.zhanghanwen.epidemicchain.usermgmt.dto;

/**
 * assign_role 的 return：userId、roleCode、dataScope。
 */
public record AssignRoleResponse(
        Long userId,
        String roleCode,
        String dataScope
) {
}
