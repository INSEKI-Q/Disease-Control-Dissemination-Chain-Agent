package com.zhanghanwen.epidemicchain.importing.entity;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;
import lombok.Data;

import java.time.LocalDateTime;

/**
 * 对应文档表4-13 其他辅助表（概要）中的 source_file。
 */
@Data
@TableName("source_file")
public class SourceFile {

    @TableId(type = IdType.AUTO)
    private Long id;

    private Long batchId;
    private String sourceType;
    private String originalName;
    private String sha256;
    private String storagePath;
    private String parseStatus;
    private LocalDateTime createdAt;
    private LocalDateTime updatedAt;
}
