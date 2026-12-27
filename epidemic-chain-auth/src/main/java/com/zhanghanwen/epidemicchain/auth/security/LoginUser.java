package com.zhanghanwen.epidemicchain.auth.security;

import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.userdetails.UserDetails;

import java.util.Collection;
import java.util.List;

/**
 * 登录用户主体：用户状态 + 角色 + 数据范围 + 权限码。
 * 权限码来自 user_permission，用于 Spring Security 的 hasAuthority 判断。
 */
public class LoginUser implements UserDetails {

    private final Long id;
    private final String username;
    private final String passwordHash;
    private final String realName;
    private final String orgCode;
    private final String regionCode;
    private final String status;
    private final String roleCode;
    private final String dataScope;
    private final List<String> permissions;

    public LoginUser(
            Long id,
            String username,
            String passwordHash,
            String realName,
            String orgCode,
            String regionCode,
            String status,
            String roleCode,
            String dataScope,
            List<String> permissions
    ) {
        this.id = id;
        this.username = username;
        this.passwordHash = passwordHash;
        this.realName = realName;
        this.orgCode = orgCode;
        this.regionCode = regionCode;
        this.status = status;
        this.roleCode = roleCode;
        this.dataScope = dataScope;
        this.permissions = List.copyOf(permissions);
    }

    public Long getId() {
        return id;
    }

    @Override
    public String getUsername() {
        return username;
    }

    @Override
    public String getPassword() {
        return passwordHash;
    }

    public String getRealName() {
        return realName;
    }

    public String getOrgCode() {
        return orgCode;
    }

    public String getRegionCode() {
        return regionCode;
    }

    public String getStatus() {
        return status;
    }

    public String getRoleCode() {
        return roleCode;
    }

    public String getDataScope() {
        return dataScope;
    }

    public List<String> getPermissions() {
        return permissions;
    }

    @Override
    public Collection<? extends GrantedAuthority> getAuthorities() {
        return permissions.stream()
                .map(SimpleGrantedAuthority::new)
                .toList();
    }

    @Override
    public boolean isAccountNonExpired() {
        return true;
    }

    @Override
    public boolean isAccountNonLocked() {
        return !"LOCKED".equals(status);
    }

    @Override
    public boolean isCredentialsNonExpired() {
        return true;
    }

    @Override
    public boolean isEnabled() {
        return "ACTIVE".equals(status);
    }
}
