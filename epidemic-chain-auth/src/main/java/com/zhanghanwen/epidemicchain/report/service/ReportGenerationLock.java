package com.zhanghanwen.epidemicchain.report.service;

import org.springframework.stereotype.Component;

import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;

/**
 * 模块13 REPORT-4091 的生成中互斥。同一个 reportType+targetNo+format
 * 正在生成时，后续请求立即返回“报表生成中”。
 */
@Component
public class ReportGenerationLock {

    private final Set<String> active = ConcurrentHashMap.newKeySet();

    public String key(String reportType, String targetNo, String format) {
        return reportType + "|" + (targetNo == null ? "" : targetNo) + "|" + format;
    }

    public boolean tryAcquire(String reportType, String targetNo, String format) {
        return active.add(key(reportType, targetNo, format));
    }

    public void release(String reportType, String targetNo, String format) {
        active.remove(key(reportType, targetNo, format));
    }
}
