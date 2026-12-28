package com.zhanghanwen.epidemicchain.review.entity;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;
import lombok.Data;

import java.math.BigDecimal;
import java.time.LocalDateTime;

/**
 * 场所台账（venue），复核字段 venue_code 的引用校验需要读取。
 */
@Data
@TableName("venue")
public class Venue {

    @TableId(type = IdType.AUTO)
    private Long id;

    private String venueCode;
    private String venueName;
    private String venueType;
    private String address;
    private String indoorOutdoor;
    private BigDecimal areaSqm;
    private String ventilation;
    private LocalDateTime createdAt;
    private LocalDateTime updatedAt;
}
