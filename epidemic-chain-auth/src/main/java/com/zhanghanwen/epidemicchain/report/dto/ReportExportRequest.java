package com.zhanghanwen.epidemicchain.report.dto;

/**
 * 模块13 export_report 的 input。
 */
public record ReportExportRequest(
        String reportType,
        String targetNo,
        String format
) {
}
