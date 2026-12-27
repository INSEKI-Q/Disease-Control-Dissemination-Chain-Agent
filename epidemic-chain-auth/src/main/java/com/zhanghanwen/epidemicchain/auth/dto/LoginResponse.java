package com.zhanghanwen.epidemicchain.auth.dto;

/**
 * login 接口 return 字段：token、userId、username、roleCode、dataScope。
 */
public record LoginResponse(
        String token,
        Long userId,
        String username,
        String roleCode,
        String dataScope
) {
}
