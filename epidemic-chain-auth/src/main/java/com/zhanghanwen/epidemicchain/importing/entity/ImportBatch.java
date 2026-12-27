package com.zhanghanwen.epidemicchain.importing.entity;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;
import lombok.Data;

import java.time.LocalDate;
import java.time.LocalDateTime;

/**
 * 对应文档表4-3 导入批次表（import_batch）。
 */
@Data
@TableName("import_batch")
public class ImportBatch {

    @TableId(type = IdType.AUTO)
    private Long id;

    private String batchNo;
    private String sourceOrg;
    private String diseaseCode;
    private LocalDate dataDate;
    private Integer fileCount;
    private Integer totalRows;
    private Integer successRows;
    private Integer errorRows;
    private String status;
    private String errorFilePath;
    private Long uploadedBy;
    private LocalDateTime createdAt;
    private LocalDateTime updatedAt;
}
