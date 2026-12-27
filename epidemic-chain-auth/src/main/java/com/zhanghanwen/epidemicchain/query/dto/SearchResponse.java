package com.zhanghanwen.epidemicchain.query.dto;

import java.util.List;

public record SearchResponse(
        List<CaseSearchRecord> records,
        long total,
        int page,
        int size
) {
}
