package com.zhanghanwen.epidemicchain.usermgmt.dto;

/**
 * 文档接口 create_user 的 input。
 * initialPassword 为调用方传入的明文字段，不接收 password_hash。
 */
public record CreateUserRequest(
        String username,
        String realName,
        String orgCode,
        String initialPassword,
        String roleCode,
        String dataScope
) {
}
