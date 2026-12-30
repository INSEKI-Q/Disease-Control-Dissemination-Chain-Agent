package com.zhanghanwen.epidemicchain.usermgmt.service;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

/**
 * 文档中五类角色的默认权限映射。
 *
 * create_user 和 assign_role 的入参只有 roleCode/dataScope，没有逐条 permissionCode；
 * 因此这里按角色给出一组默认 permission_code，并由 UserManagementService 写入 user_permission。
 */
public enum RoleDefinition {

    SYSTEM_ADMIN("系统管理员", List.of("user:manage", "permission:manage", "audit:read", "query:read")),
    DATA_ADMIN("数据管理员", List.of("data:import", "query:read", "audit:read")),
    REVIEWER("研判复核人员", List.of("link:initial_review", "query:read")),
    EXPERT("专家/科室负责人", List.of("link:final_approve", "query:read")),
    AUDITOR("审计人员", List.of("audit:read", "query:read"));

    private static final Map<String, RoleDefinition> BY_CODE = new LinkedHashMap<>();

    static {
        for (RoleDefinition role : values()) {
            BY_CODE.put(role.roleCode, role);
        }
    }

    private final String roleCode;
    private final List<String> permissions;

    RoleDefinition(String roleCode, List<String> permissions) {
        this.roleCode = roleCode;
        this.permissions = permissions;
    }

    public String roleCode() {
        return roleCode;
    }

    public List<String> permissions() {
        return permissions;
    }

    public static Optional<RoleDefinition> fromRoleCode(String roleCode) {
        if (roleCode == null) {
            return Optional.empty();
        }
        return Optional.ofNullable(BY_CODE.get(roleCode.trim()));
    }
}
