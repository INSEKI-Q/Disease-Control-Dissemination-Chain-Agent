package com.zhanghanwen.epidemicchain.common.exception;

import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * 业务异常基类。异常的业务码形如 AUTH-4001，由 GlobalExceptionHandler 统一转为 Result。
 */
public class BizException extends RuntimeException {

    private static final Pattern HTTP_CODE_PATTERN = Pattern.compile("-(\\d{3})\\d*$");

    private final String businessCode;

    public BizException(String businessCode, String message) {
        super(message);
        this.businessCode = businessCode;
    }

    public String getBusinessCode() {
        return businessCode;
    }

    /**
     * AUTH-4001 -> 400，AUTH-4011 -> 401，AUTH-4031 -> 403。
     */
    public int getHttpStatus() {
        if (businessCode == null) {
            return 500;
        }
        Matcher matcher = HTTP_CODE_PATTERN.matcher(businessCode);
        if (!matcher.find()) {
            return 500;
        }
        return Integer.parseInt(matcher.group(1));
    }
}
