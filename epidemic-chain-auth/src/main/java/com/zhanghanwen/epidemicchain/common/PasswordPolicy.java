package com.zhanghanwen.epidemicchain.common;

import java.util.regex.Pattern;

/**
 * 课程实现的密码格式规则：8—64 位，至少包含一个字母和一个数字。
 * 文档只写了“密码格式错误”这一异常，具体正则可在需求确认后配置化。
 */
public final class PasswordPolicy {

    private static final Pattern PASSWORD_PATTERN =
            Pattern.compile("^(?=.*[A-Za-z])(?=.*\\d).{8,64}$");

    private PasswordPolicy() {
    }

    public static boolean isValid(String password) {
        return password != null && PASSWORD_PATTERN.matcher(password).matches();
    }
}
