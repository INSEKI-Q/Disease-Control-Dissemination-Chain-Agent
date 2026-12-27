package com.zhanghanwen.epidemicchain.common.exception;

/**
 * 模块3：数据接入与解析模块的自定义异常。
 */
public class ImportException extends BizException {

    public static final String FILE_EMPTY = "IMPORT-4001";
    public static final String FORMAT_ERROR = "IMPORT-4002";
    public static final String MISSING_COLUMN = "IMPORT-4003";
    public static final String NOT_FOUND = "IMPORT-4041";
    public static final String DUPLICATE = "IMPORT-4091";
    public static final String IMPORT_FAILED = "IMPORT-5001";

    public ImportException(String businessCode, String message) {
        super(businessCode, message);
    }
}
