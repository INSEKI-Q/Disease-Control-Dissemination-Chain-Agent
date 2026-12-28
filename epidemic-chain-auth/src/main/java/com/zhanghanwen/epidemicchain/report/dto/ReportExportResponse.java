package com.zhanghanwen.epidemicchain.report.dto;

public record ReportExportResponse(
        String reportNo,
        String filePath,
        String status
) {
}
