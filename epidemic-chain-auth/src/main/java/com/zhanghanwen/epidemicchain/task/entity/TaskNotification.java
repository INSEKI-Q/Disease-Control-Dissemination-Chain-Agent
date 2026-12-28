package com.zhanghanwen.epidemicchain.task.entity;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;
import lombok.Data;

import java.time.LocalDateTime;

/**
 * 模块14 站内通知/待办表（list_notifications 落库所需；文档只列了
 * suspicion_item、verification_task，这是实现补表）。
 */
@Data
@TableName("task_notification")
public class TaskNotification {

    @TableId(type = IdType.AUTO)
    private Long id;

    private Long userId;
    private Long taskId;
    private String notificationType;
    private String title;
    private String content;
    private Boolean isRead;
    private String dedupeKey;
    private LocalDateTime readAt;
    private LocalDateTime createdAt;
}
