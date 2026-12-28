package com.zhanghanwen.epidemicchain.report.service;

import java.util.List;

/**
 * 报告生成器生成的中间文档：摘要 + 若干表格。
 */
public record ReportDocument(
        String title,
        List<String> summary,
        List<ReportSection> sections
) {
    public record ReportSection(
            String title,
            List<String> headers,
            List<List<String>> rows
    ) {
    }
}
