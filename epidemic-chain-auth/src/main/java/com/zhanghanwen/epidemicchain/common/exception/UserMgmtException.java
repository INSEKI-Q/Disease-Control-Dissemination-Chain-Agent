package com.zhanghanwen.epidemicchain.common.exception;

/**
 * 模块2：用户与权限管理模块的自定义异常。
 */
public class UserMgmtException extends BizException {

    public static final String INVALID_PARAM = "USER-4001";
    public static final String NOT_FOUND = "USER-4041";
    public static final String USERNAME_EXISTS = "USER-4091";
    public static final String STATUS_CONFLICT = "USER-4092";

    public UserMgmtException(String businessCode, String message) {
        super(businessCode, message);
    }
}
