package com.zhanghanwen.epidemicchain.report.controller;

import com.zhanghanwen.epidemicchain.common.api.Result;
import com.zhanghanwen.epidemicchain.report.dto.ReportExportRequest;
import com.zhanghanwen.epidemicchain.report.dto.ReportExportResponse;
import com.zhanghanwen.epidemicchain.report.service.ReportService;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * 模块13：export_report。
 */
@RestController
@RequestMapping("/api/reports")
@RequiredArgsConstructor
public class ReportController {

    private final ReportService reportService;

    @PostMapping("/export")
    public Result<ReportExportResponse> exportReport(
            @RequestBody(required = false) ReportExportRequest request
    ) {
        return Result.success(reportService.exportReport(request));
    }
}
