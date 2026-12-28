package com.zhanghanwen.epidemicchain.report.entity;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;
import lombok.Data;

import java.time.LocalDateTime;

/**
 * 模块13 report_record 报告记录表。
 */
@Data
@TableName("report_record")
public class ReportRecord {

    @TableId(type = IdType.AUTO)
    private Long id;

    private String reportNo;
    private String reportType;
    private String targetNo;
    private String format;
    private String filePath;
    private Long generatedBy;
    private Long approvedBy;
    private String status;
    private LocalDateTime createdAt;
    private LocalDateTime updatedAt;
}
