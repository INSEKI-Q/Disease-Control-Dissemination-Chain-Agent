package com.zhanghanwen.epidemicchain.review.entity;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;
import lombok.Data;

import java.time.LocalDateTime;

/**
 * 共同暴露事件（exposure_event），终审字段 exposure_event_no 的引用校验需要读取。
 */
@Data
@TableName("exposure_event")
public class ExposureEvent {

    @TableId(type = IdType.AUTO)
    private Long id;

    private String eventNo;
    private Long venueId;
    private LocalDateTime startAt;
    private LocalDateTime endAt;
    private String description;
    private LocalDateTime createdAt;
    private LocalDateTime updatedAt;
}
