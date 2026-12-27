package com.zhanghanwen.epidemicchain.query.entity;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;
import lombok.Data;

import java.time.LocalDateTime;

/**
 * 文档表4-5 病例个案表（case_report），查询模块只读使用。
 */
@Data
@TableName("case_report")
public class CaseReport {

    @TableId(type = IdType.AUTO)
    private Long id;

    private String caseNo;
    private Long personId;
    private String caseType;
    private String clinicalSeverity;
    private LocalDateTime onsetAt;
    private LocalDateTime consultAt;
    private LocalDateTime diagnosisAt;
    private LocalDateTime reportAt;
    private LocalDateTime isolationStartAt;
    private String currentStatus;
    private Integer vaccineDoses;
    private String regionCode;
    private Long sourceFileId;
    private Long importBatchId;
    private String dataStatus;
    private LocalDateTime createdAt;
    private LocalDateTime updatedAt;
}
