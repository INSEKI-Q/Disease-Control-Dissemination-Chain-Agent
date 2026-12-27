package com.zhanghanwen.epidemicchain.query.controller;

import com.zhanghanwen.epidemicchain.common.api.Result;
import com.zhanghanwen.epidemicchain.query.dto.SearchRequest;
import com.zhanghanwen.epidemicchain.query.dto.SearchResponse;
import com.zhanghanwen.epidemicchain.query.service.QueryService;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * 模块16：综合查询模块，只读。
 */
@RestController
@RequestMapping("/api/query")
@RequiredArgsConstructor
public class QueryController {

    private final QueryService queryService;

    @PostMapping("/cases/search")
    @PreAuthorize("hasAuthority('query:read')")
    public Result<SearchResponse> queryCaseData(@RequestBody SearchRequest request) {
        return Result.success(queryService.searchCases(request));
    }
}
