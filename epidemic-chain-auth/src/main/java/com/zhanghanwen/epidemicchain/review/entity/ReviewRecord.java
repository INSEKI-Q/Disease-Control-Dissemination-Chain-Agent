package com.zhanghanwen.epidemicchain.review.entity;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;
import lombok.Data;

import java.time.LocalDateTime;

/**
 * 文档表4-10 复核记录表（review_record）。
 * result 是实现补充字段：SUCCESS / FAIL，用于把失败审核尝试也写入复核记录。
 */
@Data
@TableName("review_record")
public class ReviewRecord {

    @TableId(type = IdType.AUTO)
    private Long id;

    private String objectType;
    private Long objectId;
    private String stage;
    private String action;
    private Long reviewerId;
    private String comment;
    private String beforeJson;
    private String afterJson;
    private String result;
    private LocalDateTime createdAt;
}
