package com.zhanghanwen.epidemicchain.common.exception;

/**
 * 模块1：用户认证与权限模块的自定义异常。
 */
public class AuthException extends BizException {

    public static final String PASSWORD_FORMAT = "AUTH-4001";
    public static final String BAD_CREDENTIALS = "AUTH-4011";
    public static final String UNAUTHENTICATED = "AUTH-4012";
    public static final String FORBIDDEN = "AUTH-4031";

    public AuthException(String businessCode, String message) {
        super(businessCode, message);
    }
}
