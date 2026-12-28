package com.zhanghanwen.epidemicchain.task.entity;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;
import lombok.Data;

import java.time.LocalDateTime;

/**
 * 模块14 verification_task 核查任务表。
 */
@Data
@TableName("verification_task")
public class VerificationTask {

    @TableId(type = IdType.AUTO)
    private Long id;

    private String taskNo;
    private Long suspicionId;
    private String content;
    private String priority;
    private Long assigneeId;
    private LocalDateTime dueDate;
    private String status;
    private String feedback;
    private Long createdBy;
    private LocalDateTime createdAt;
    private LocalDateTime updatedAt;
}
