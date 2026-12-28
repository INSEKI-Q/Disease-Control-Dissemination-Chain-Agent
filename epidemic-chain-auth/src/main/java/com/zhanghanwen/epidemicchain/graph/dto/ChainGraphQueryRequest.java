package com.zhanghanwen.epidemicchain.graph.dto;

import java.time.LocalDateTime;

/**
 * 模块13 query_chain_graph 的 input。
 */
public record ChainGraphQueryRequest(
        String caseNo,
        Integer generation,
        LocalDateTime startTime,
        LocalDateTime endTime,
        String venueCode,
        String riskLevel
) {
}
