package com.zhanghanwen.epidemicchain.query.dto;

/**
 * POST /api/query/cases/search 的 JSON 请求体，与文档中的 SearchRequest 对应。
 */
public record SearchRequest(
        SearchCriteria search,
        Integer page,
        Integer size,
        String sortBy,
        String sortOrder,
        Boolean includeHistory
) {
}
