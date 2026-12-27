package com.zhanghanwen.epidemicchain.auth.service;

import com.zhanghanwen.epidemicchain.auth.security.LoginUser;
import com.zhanghanwen.epidemicchain.auth.security.SecurityUtils;
import org.springframework.stereotype.Service;

/**
 * 数据范围过滤（模块1的权限校验器负责计算范围，其他业务模块用 canAccess 或当前用户范围做查询条件）。
 *
 * data_scope 的示例值来自文档的“机构编码、辖区编码或全部”约定：
 *   全部/ALL             -> 全部范围
 *   当前用户的 orgCode   -> 本机构范围
 *   当前用户的 regionCode -> 本辖区范围
 * 同时支持 ORG:xxx、REGION:xxx 的显式写法，便于后续模块扩展。
 */
@Service
public class DataScopeService {

    public DataScope currentScope() {
        return resolve(SecurityUtils.currentUser());
    }

    public DataScope resolve(LoginUser user) {
        return resolve(user.getDataScope(), user);
    }

    public DataScope resolve(String rawScope, LoginUser user) {
        if (rawScope == null || rawScope.isBlank()) {
            return new DataScope(DataScopeType.NONE, null);
        }
        String scope = rawScope.trim();
        if ("全部".equals(scope) || "ALL".equalsIgnoreCase(scope)) {
            return new DataScope(DataScopeType.ALL, null);
        }
        if (scope.regionMatches(true, 0, "ORG:", 0, 4)) {
            return new DataScope(DataScopeType.ORG, scope.substring(4));
        }
        if (scope.regionMatches(true, 0, "REGION:", 0, 7)) {
            return new DataScope(DataScopeType.REGION, scope.substring(7));
        }
        if (scope.equals(user.getOrgCode())) {
            return new DataScope(DataScopeType.ORG, scope);
        }
        if (scope.equals(user.getRegionCode())) {
            return new DataScope(DataScopeType.REGION, scope);
        }
        return new DataScope(DataScopeType.NONE, null);
    }

    /**
     * 判断当前用户是否可访问某个机构/辖区下的数据。
     */
    public boolean canAccess(LoginUser user, String resourceOrgCode, String resourceRegionCode) {
        DataScope scope = resolve(user);
        return switch (scope.type()) {
            case ALL -> true;
            case ORG -> scope.value() != null && scope.value().equals(resourceOrgCode);
            case REGION -> scope.value() != null && scope.value().equals(resourceRegionCode);
            case NONE -> false;
        };
    }
}
