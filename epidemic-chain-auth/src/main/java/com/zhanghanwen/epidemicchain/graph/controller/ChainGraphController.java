package com.zhanghanwen.epidemicchain.graph.controller;

import com.zhanghanwen.epidemicchain.common.api.Result;
import com.zhanghanwen.epidemicchain.graph.dto.ChainGraphQueryRequest;
import com.zhanghanwen.epidemicchain.graph.dto.ChainGraphResponse;
import com.zhanghanwen.epidemicchain.graph.service.ChainGraphService;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * 模块13：query_chain_graph。
 */
@RestController
@RequestMapping("/api/graph")
@RequiredArgsConstructor
public class ChainGraphController {

    private final ChainGraphService chainGraphService;

    @PostMapping({"/chains/query", "/query"})
    public Result<ChainGraphResponse> queryChainGraph(
            @RequestBody(required = false) ChainGraphQueryRequest request
    ) {
        return Result.success(chainGraphService.queryChainGraph(request));
    }
}
