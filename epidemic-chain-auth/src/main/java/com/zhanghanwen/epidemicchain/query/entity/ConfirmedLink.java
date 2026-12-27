package com.zhanghanwen.epidemicchain.query.entity;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;
import lombok.Data;

import java.time.LocalDateTime;

/**
 * 文档表4-11 正式传播链表（confirmed_link），查询模块只读使用。
 */
@Data
@TableName("confirmed_link")
public class ConfirmedLink {

    @TableId(type = IdType.AUTO)
    private Long id;

    private String linkNo;
    private Long sourceCaseId;
    private Long targetCaseId;
    private Long exposureEventId;
    private String relationType;
    private Integer generation;
    private LocalDateTime exposureStart;
    private LocalDateTime exposureEnd;
    private Long venueId;
    private String contactMode;
    private Integer durationMinutes;
    private String finalRiskLevel;
    private String evidenceSummary;
    private Long sourceCandidateId;
    private Long confirmedBy;
    private Long expertApprovedBy;
    private LocalDateTime confirmedAt;
    private Integer versionNo;
    private String status;
    private LocalDateTime createdAt;
    private LocalDateTime updatedAt;
}
