package com.zhanghanwen.epidemicchain.usermgmt.controller;

import com.zhanghanwen.epidemicchain.common.api.Result;
import com.zhanghanwen.epidemicchain.usermgmt.dto.AssignRoleRequest;
import com.zhanghanwen.epidemicchain.usermgmt.dto.AssignRoleResponse;
import com.zhanghanwen.epidemicchain.usermgmt.dto.CreateUserRequest;
import com.zhanghanwen.epidemicchain.usermgmt.dto.CreateUserResponse;
import com.zhanghanwen.epidemicchain.usermgmt.dto.UserOverviewResponse;
import com.zhanghanwen.epidemicchain.usermgmt.service.UserManagementService;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * 模块2：管理员建号（create_user）和角色/数据范围分配（assign_role）。
 */
@RestController
@RequestMapping("/api/admin/users")
@RequiredArgsConstructor
public class UserManagementController {

    private final UserManagementService userManagementService;

    @GetMapping("/overview")
    @PreAuthorize("hasAnyAuthority('user:manage', 'permission:manage')")
    public Result<UserOverviewResponse> getUserOverview() {
        return Result.success(userManagementService.getUserOverview());
    }

    @PostMapping
    @PreAuthorize("hasAuthority('user:manage')")
    public Result<CreateUserResponse> createUser(@RequestBody CreateUserRequest request) {
        return Result.success(userManagementService.createUser(request));
    }

    @PutMapping("/{userId}/role")
    @PreAuthorize("hasAuthority('permission:manage')")
    public Result<AssignRoleResponse> assignRole(
            @PathVariable Long userId,
            @RequestBody AssignRoleRequest request
    ) {
        return Result.success(userManagementService.assignRole(userId, request));
    }
}
