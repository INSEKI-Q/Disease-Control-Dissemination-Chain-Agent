package com.zhanghanwen.epidemicchain.usermgmt.service;

import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.zhanghanwen.epidemicchain.auth.entity.SysUser;
import com.zhanghanwen.epidemicchain.auth.entity.UserPermission;
import com.zhanghanwen.epidemicchain.auth.mapper.SysUserMapper;
import com.zhanghanwen.epidemicchain.auth.mapper.UserPermissionMapper;
import com.zhanghanwen.epidemicchain.auth.security.LoginUser;
import com.zhanghanwen.epidemicchain.auth.security.SecurityUtils;
import com.zhanghanwen.epidemicchain.auth.service.AuditService;
import com.zhanghanwen.epidemicchain.auth.service.PermissionChecker;
import com.zhanghanwen.epidemicchain.common.PasswordPolicy;
import com.zhanghanwen.epidemicchain.common.exception.AuthException;
import com.zhanghanwen.epidemicchain.common.exception.UserMgmtException;
import com.zhanghanwen.epidemicchain.usermgmt.dto.AssignRoleRequest;
import com.zhanghanwen.epidemicchain.usermgmt.dto.AssignRoleResponse;
import com.zhanghanwen.epidemicchain.usermgmt.dto.CreateUserRequest;
import com.zhanghanwen.epidemicchain.usermgmt.dto.CreateUserResponse;
import com.zhanghanwen.epidemicchain.usermgmt.dto.UserOverviewResponse;
import lombok.RequiredArgsConstructor;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;

/**
 * 模块2：用户与权限管理。只做管理员建号和角色/数据范围授权，不做登录认证。
 */
@Service
@RequiredArgsConstructor
public class UserManagementService {

    private final SysUserMapper sysUserMapper;
    private final UserPermissionMapper userPermissionMapper;
    private final PasswordEncoder passwordEncoder;
    private final AuditService auditService;
    private final PermissionChecker permissionChecker;

    /**
     * 用户管理 / 权限管理页总览：全部账号、角色及权限。不返回任何密码或联系方式密文。
     */
    public UserOverviewResponse getUserOverview() {
        if (!permissionChecker.hasPermission("user:manage")
                && !permissionChecker.hasPermission("permission:manage")) {
            throw new AuthException(AuthException.FORBIDDEN, "无权限");
        }
        List<SysUser> users = sysUserMapper.selectList(
                Wrappers.<SysUser>lambdaQuery().orderByAsc(SysUser::getId)
        );
        List<UserPermission> rows = userPermissionMapper.selectList(
                Wrappers.<UserPermission>lambdaQuery()
                        .eq(UserPermission::getStatus, "ACTIVE")
                        .orderByAsc(UserPermission::getId)
        );
        Map<Long, List<UserPermission>> rowsByUser = new HashMap<>();
        for (UserPermission permission : rows) {
            rowsByUser.computeIfAbsent(permission.getUserId(), ignored -> new ArrayList<>()).add(permission);
        }

        List<UserOverviewResponse.UserItem> items = new ArrayList<>();
        Map<String, Long> roleUserCounts = new HashMap<>();
        for (SysUser user : users) {
            List<UserPermission> userRows = rowsByUser.getOrDefault(user.getId(), List.of());
            LinkedHashSet<String> roleCodes = new LinkedHashSet<>();
            LinkedHashSet<String> permissions = new LinkedHashSet<>();
            LinkedHashSet<String> dataScopes = new LinkedHashSet<>();
            for (UserPermission row : userRows) {
                if (row.getRoleCode() != null && !row.getRoleCode().isBlank()) {
                    roleCodes.add(row.getRoleCode());
                }
                if (row.getPermissionCode() != null && !row.getPermissionCode().isBlank()) {
                    permissions.add(row.getPermissionCode());
                }
                if (row.getDataScope() != null && !row.getDataScope().isBlank()) {
                    dataScopes.add(row.getDataScope());
                }
            }
            for (String roleCode : roleCodes) {
                roleUserCounts.merge(roleCode, 1L, Long::sum);
            }
            items.add(new UserOverviewResponse.UserItem(
                    user.getId(),
                    user.getUsername(),
                    user.getRealName(),
                    user.getOrgCode(),
                    user.getRegionCode(),
                    user.getStatus(),
                    user.getLastLoginAt(),
                    user.getCreatedAt(),
                    new ArrayList<>(roleCodes),
                    new ArrayList<>(permissions),
                    new ArrayList<>(dataScopes)
            ));
        }

        List<UserOverviewResponse.RoleItem> roleItems = new ArrayList<>();
        for (RoleDefinition role : RoleDefinition.values()) {
            roleItems.add(new UserOverviewResponse.RoleItem(
                    role.roleCode(),
                    role.permissions(),
                    roleUserCounts.getOrDefault(role.roleCode(), 0L)
            ));
        }
        return new UserOverviewResponse(items, roleItems);
    }

    /**
     * create_user：创建 sys_user、按角色写入 user_permission、写审计日志，事务内完成。
     */
    @Transactional
    public CreateUserResponse createUser(CreateUserRequest request) {
        permissionChecker.requirePermission("user:manage");
        LoginUser operator = SecurityUtils.currentUser();

        String username = trim(request == null ? null : request.username());
        String realName = trim(request == null ? null : request.realName());
        String orgCode = trim(request == null ? null : request.orgCode());
        String initialPassword = request == null ? null : request.initialPassword();
        String roleCode = trim(request == null ? null : request.roleCode());
        String dataScope = trim(request == null ? null : request.dataScope());

        validateCreateUser(username, realName, orgCode, initialPassword, roleCode, dataScope);
        RoleDefinition role = RoleDefinition.fromRoleCode(roleCode)
                .orElseThrow(this::invalidParam);

        Long existing = sysUserMapper.selectCount(
                Wrappers.<SysUser>lambdaQuery().eq(SysUser::getUsername, username)
        );
        if (existing != null && existing > 0) {
            throw new UserMgmtException(UserMgmtException.USERNAME_EXISTS, "用户名已存在");
        }

        LocalDateTime now = LocalDateTime.now();
        SysUser user = new SysUser();
        user.setUsername(username);
        user.setPasswordHash(passwordEncoder.encode(initialPassword));
        user.setRealName(realName);
        user.setOrgCode(orgCode);
        user.setRegionCode(null);
        user.setPhoneCipher(null);
        user.setStatus("ACTIVE");
        user.setLastLoginAt(null);

        try {
            sysUserMapper.insert(user);
        } catch (DuplicateKeyException exception) {
            throw new UserMgmtException(UserMgmtException.USERNAME_EXISTS, "用户名已存在");
        }

        insertPermissions(user.getId(), role, dataScope, operator.getId(), now);

        Map<String, Object> after = new LinkedHashMap<>();
        after.put("username", username);
        after.put("realName", realName);
        after.put("orgCode", orgCode);
        after.put("status", user.getStatus());
        after.put("roleCode", role.roleCode());
        after.put("dataScope", dataScope);
        auditService.recordUserManagementSuccess(
                "CREATE_USER", user.getId(), user.getUsername(), null, after
        );

        return new CreateUserResponse(user.getId(), user.getUsername(), user.getStatus());
    }

    /**
     * assign_role：用户必须已存在且为 ACTIVE；在一个事务中替换该用户的角色权限行。
     */
    @Transactional
    public AssignRoleResponse assignRole(Long userId, AssignRoleRequest request) {
        permissionChecker.requirePermission("permission:manage");
        LoginUser operator = SecurityUtils.currentUser();

        String roleCode = trim(request == null ? null : request.roleCode());
        String dataScope = trim(request == null ? null : request.dataScope());
        validateAssignRole(userId, roleCode, dataScope);
        RoleDefinition role = RoleDefinition.fromRoleCode(roleCode)
                .orElseThrow(this::invalidParam);

        SysUser target = sysUserMapper.selectById(userId);
        if (target == null) {
            throw new UserMgmtException(UserMgmtException.NOT_FOUND, "用户不存在");
        }
        if (!"ACTIVE".equals(target.getStatus())) {
            throw new UserMgmtException(UserMgmtException.STATUS_CONFLICT, "用户状态冲突");
        }

        List<UserPermission> beforeRows = activePermissionRows(userId);
        Map<String, Object> before = permissionSummary(beforeRows);

        // 授权配置器：替换用户的有效角色映射；事务失败时回滚，旧角色和旧数据范围保持。
        userPermissionMapper.delete(
                Wrappers.<UserPermission>lambdaQuery().eq(UserPermission::getUserId, userId)
        );
        LocalDateTime now = LocalDateTime.now();
        insertPermissions(userId, role, dataScope, operator.getId(), now);

        Map<String, Object> after = new LinkedHashMap<>();
        after.put("roleCode", role.roleCode());
        after.put("dataScope", dataScope);
        auditService.recordUserManagementSuccess(
                "ASSIGN_ROLE", target.getId(), target.getUsername(), before, after
        );

        return new AssignRoleResponse(userId, role.roleCode(), dataScope);
    }

    private void insertPermissions(
            Long userId,
            RoleDefinition role,
            String dataScope,
            Long grantedBy,
            LocalDateTime grantedAt
    ) {
        for (String permissionCode : role.permissions()) {
            UserPermission permission = new UserPermission();
            permission.setUserId(userId);
            permission.setRoleCode(role.roleCode());
            permission.setPermissionCode(permissionCode);
            permission.setDataScope(dataScope);
            permission.setGrantedBy(grantedBy);
            permission.setGrantedAt(grantedAt);
            permission.setStatus("ACTIVE");
            userPermissionMapper.insert(permission);
        }
    }

    private List<UserPermission> activePermissionRows(Long userId) {
        return userPermissionMapper.selectList(
                Wrappers.<UserPermission>lambdaQuery()
                        .eq(UserPermission::getUserId, userId)
                        .eq(UserPermission::getStatus, "ACTIVE")
                        .orderByAsc(UserPermission::getId)
        );
    }

    private Map<String, Object> permissionSummary(List<UserPermission> rows) {
        Map<String, Object> summary = new LinkedHashMap<>();
        summary.put("roleCodes", rows.stream().map(UserPermission::getRoleCode).distinct().toList());
        summary.put("permissions", rows.stream().map(UserPermission::getPermissionCode).distinct().toList());
        summary.put("dataScopes", rows.stream().map(UserPermission::getDataScope).distinct().toList());
        return summary;
    }

    private void validateCreateUser(
            String username,
            String realName,
            String orgCode,
            String initialPassword,
            String roleCode,
            String dataScope
    ) {
        if (isBlankOrTooLong(username, 64)
                || isBlankOrTooLong(realName, 64)
                || isBlankOrTooLong(orgCode, 64)
                || isBlankOrTooLong(roleCode, 32)
                || isBlankOrTooLong(dataScope, 255)
                || !PasswordPolicy.isValid(initialPassword)) {
            throw invalidParam();
        }
    }

    private void validateAssignRole(Long userId, String roleCode, String dataScope) {
        if (userId == null || userId <= 0
                || isBlankOrTooLong(roleCode, 32)
                || isBlankOrTooLong(dataScope, 255)) {
            throw invalidParam();
        }
    }

    private boolean isBlankOrTooLong(String value, int maxLength) {
        return value == null || value.isBlank() || value.length() > maxLength;
    }

    private String trim(String value) {
        return value == null ? null : value.trim();
    }

    private UserMgmtException invalidParam() {
        return new UserMgmtException(UserMgmtException.INVALID_PARAM, "参数或初始密码格式错误");
    }
}
