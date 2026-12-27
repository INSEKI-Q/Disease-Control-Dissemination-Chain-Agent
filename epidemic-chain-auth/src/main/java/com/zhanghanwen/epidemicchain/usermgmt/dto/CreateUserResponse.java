package com.zhanghanwen.epidemicchain.usermgmt.dto;

/**
 * create_user 的 return：userId、username、status。
 */
public record CreateUserResponse(
        Long userId,
        String username,
        String status
) {
}
