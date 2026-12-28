package com.zhanghanwen.epidemicchain.audit.controller;

import com.zhanghanwen.epidemicchain.audit.dto.AuditAppendRequest;
import com.zhanghanwen.epidemicchain.audit.dto.AuditAppendResponse;
import com.zhanghanwen.epidemicchain.audit.dto.AuditLogQueryRequest;
import com.zhanghanwen.epidemicchain.audit.dto.AuditLogQueryResponse;
import com.zhanghanwen.epidemicchain.audit.service.AuditLogService;
import com.zhanghanwen.epidemicchain.common.api.Result;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * 模块15：审计日志查询和追加接口。
 */
@RestController
@RequestMapping("/api/audit")
@RequiredArgsConstructor
public class AuditController {

    private final AuditLogService auditLogService;

    @PostMapping("/logs/query")
    public Result<AuditLogQueryResponse> queryAuditLogs(
            @RequestBody(required = false) AuditLogQueryRequest request
    ) {
        return Result.success(auditLogService.queryAuditLogs(request));
    }

    @PostMapping("/logs")
    public Result<AuditAppendResponse> appendAuditLog(
            @RequestBody(required = false) AuditAppendRequest request
    ) {
        return Result.success(auditLogService.appendAuditLog(request));
    }
}
