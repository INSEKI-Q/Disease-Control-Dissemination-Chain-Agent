package com.zhanghanwen.epidemicchain.auth.service;

public record DataScope(DataScopeType type, String value) {

    public boolean isAll() {
        return type == DataScopeType.ALL;
    }
}
