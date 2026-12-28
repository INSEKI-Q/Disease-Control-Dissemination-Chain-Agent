package com.zhanghanwen.epidemicchain.common.exception;

/**
 * 模块13：传播链图谱与报告模块的图谱异常。
 */
public class GraphException extends BizException {

    public static final String INVALID_PARAM = "GRAPH-4001";
    public static final String QUERY_FAILED = "GRAPH-5001";

    public GraphException(String businessCode, String message) {
        super(businessCode, message);
    }
}
