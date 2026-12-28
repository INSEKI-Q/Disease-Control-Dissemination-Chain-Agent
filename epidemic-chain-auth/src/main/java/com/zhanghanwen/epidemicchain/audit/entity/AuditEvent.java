package com.zhanghanwen.epidemicchain.audit.entity;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;
import lombok.Data;

import java.time.LocalDateTime;

/**
 * 模块15 审计事件的幂等索引：eventId -> audit_log.id，并保存 eventType。
 * 这样不改已有 audit_log 表结构，也能支持 append_audit_log 的 eventId 幂等。
 */
@Data
@TableName("audit_event")
public class AuditEvent {

    @TableId(type = IdType.INPUT)
    private String eventId;

    private String eventType;
    private Long auditId;
    private LocalDateTime createdAt;
}
