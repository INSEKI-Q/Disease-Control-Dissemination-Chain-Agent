package com.zhanghanwen.epidemicchain.task.entity;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;
import lombok.Data;

import java.time.LocalDateTime;

/**
 * 模块14 suspicion_item 疑点清单表。
 */
@Data
@TableName("suspicion_item")
public class SuspicionItem {

    @TableId(type = IdType.AUTO)
    private Long id;

    private String suspicionNo;
    private Long taskId;
    private Long candidateLinkId;
    private String suspicionType;
    private String severity;
    private String status;
    private String description;
    private LocalDateTime createdAt;
    private LocalDateTime updatedAt;
}
