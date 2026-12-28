package com.zhanghanwen.epidemicchain.common.exception;

/**
 * 模块12：人工复核与审批模块的自定义异常。
 */
public class ReviewException extends BizException {

    public static final String INVALID_ACTION_OR_FIELD = "REVIEW-4001";
    public static final String NOT_FOUND = "REVIEW-4041";
    public static final String STATUS_NOT_ALLOWED = "REVIEW-4091";
    public static final String SAVE_FAILED = "REVIEW-5001";

    public ReviewException(String businessCode, String message) {
        super(businessCode, message);
    }
}
