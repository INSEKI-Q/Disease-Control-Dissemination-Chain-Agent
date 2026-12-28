package com.zhanghanwen.epidemicchain.common.exception;

/**
 * 模块13：传播链图谱与报告模块的报告异常。
 */
public class ReportException extends BizException {

    public static final String INVALID_PARAM = "REPORT-4001";
    public static final String TARGET_NOT_FOUND = "REPORT-4041";
    public static final String GENERATING = "REPORT-4091";
    public static final String EXPORT_FAILED = "REPORT-5001";

    public ReportException(String businessCode, String message) {
        super(businessCode, message);
    }
}
