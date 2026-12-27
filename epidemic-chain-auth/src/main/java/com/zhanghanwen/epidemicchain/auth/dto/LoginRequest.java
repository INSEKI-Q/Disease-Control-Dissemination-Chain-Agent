package com.zhanghanwen.epidemicchain.auth.dto;

/**
 * login 接口入参。调用方只传明文密码，password_hash 不进入请求 DTO。
 */
public record LoginRequest(String username, String password) {
}
