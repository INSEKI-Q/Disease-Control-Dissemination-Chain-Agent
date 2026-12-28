package com.zhanghanwen.epidemicchain.common.exception;

/**
 * 模块14：任务派发与通知模块的自定义异常。
 */
public class TaskNoticeException extends BizException {

    public static final String INVALID_PARAM = "TASK-4001";
    public static final String SUSPICION_NOT_FOUND = "TASK-4041";
    public static final String DUPLICATE_TASK = "TASK-4091";
    public static final String DISPATCH_FAILED = "TASK-5001";
    public static final String NOTIFICATION_QUERY_FAILED = "TASK-5002";

    public TaskNoticeException(String businessCode, String message) {
        super(businessCode, message);
    }
}
