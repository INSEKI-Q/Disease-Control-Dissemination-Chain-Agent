package com.zhanghanwen.epidemicchain.auth.entity;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;
import lombok.Data;

import java.time.LocalDateTime;

/**
 * 对应文档表4-12 审计日志表（audit_log），仅追加，不更新、不删除。
 */
@Data
@TableName("audit_log")
public class AuditLog {

    @TableId(type = IdType.AUTO)
    private Long id;

    private Long userId;
    private String username;
    private String module;
    private String action;
    private String objectType;
    private String objectId;
    private String beforeJson;
    private String afterJson;
    private String result;
    private LocalDateTime createdAt;
}
