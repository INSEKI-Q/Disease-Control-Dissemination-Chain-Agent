package com.zhanghanwen.epidemicchain.usermgmt.dto;

/**
 * assign_role 的请求体；userId 由路径参数传入。
 */
public record AssignRoleRequest(
        String roleCode,
        String dataScope
) {
}
