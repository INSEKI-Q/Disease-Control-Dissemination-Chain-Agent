package com.zhanghanwen.epidemicchain.common.exception;

/**
 * 模块15：数据持久化与审计模块的自定义异常。
 */
public class AuditException extends BizException {

    public static final String INVALID_PARAM = "AUDIT-4001";
    public static final String INCOMPLETE_EVENT = "AUDIT-4002";
    public static final String QUERY_FAILED = "AUDIT-5001";
    public static final String APPEND_FAILED = "AUDIT-5002";

    public AuditException(String businessCode, String message) {
        super(businessCode, message);
    }
}
