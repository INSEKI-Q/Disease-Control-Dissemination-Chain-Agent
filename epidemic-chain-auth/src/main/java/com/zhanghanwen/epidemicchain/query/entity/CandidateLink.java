package com.zhanghanwen.epidemicchain.query.entity;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;
import lombok.Data;

import java.math.BigDecimal;
import java.time.LocalDateTime;

/**
 * 文档表4-9 候选传播链表（candidate_link），查询模块只读使用。
 */
@Data
@TableName("candidate_link")
public class CandidateLink {

    @TableId(type = IdType.AUTO)
    private Long id;

    private Long taskId;
    private String candidateNo;
    private Long sourceCaseId;
    private Long targetCaseId;
    private String relationType;
    private String riskLevel;
    private BigDecimal riskScore;
    private Integer suggestedGeneration;
    private LocalDateTime exposureStart;
    private LocalDateTime exposureEnd;
    private Long venueId;
    private String evidenceJson;
    private String ruleHitsJson;
    private String counterEvidenceJson;
    private String modelReason;
    private BigDecimal modelConfidence;
    private String status;
    private Integer versionNo;
    private LocalDateTime createdAt;
    private LocalDateTime updatedAt;
}
