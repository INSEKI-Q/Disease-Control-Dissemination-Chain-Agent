package com.zhanghanwen.epidemicchain.query.dto;

public record SourceFileSummary(
        Long fileId,
        String sourceType,
        String originalName,
        String sha256,
        String parseStatus
) {
}
