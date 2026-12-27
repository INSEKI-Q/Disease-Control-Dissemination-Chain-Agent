package com.zhanghanwen.epidemicchain.common.exception;

/**
 * 模块16：综合查询模块的自定义异常。
 */
public class QueryException extends BizException {

    public static final String PARAM_ERROR = "QUERY-4001";
    public static final String QUERY_FAILED = "QUERY-5001";

    public QueryException(String businessCode, String message) {
        super(businessCode, message);
    }
}
