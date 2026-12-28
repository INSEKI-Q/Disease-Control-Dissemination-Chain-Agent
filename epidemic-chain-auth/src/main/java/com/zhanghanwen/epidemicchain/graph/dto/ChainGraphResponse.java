package com.zhanghanwen.epidemicchain.graph.dto;

import java.util.List;
import java.util.Map;

public record ChainGraphResponse(
        List<Map<String, Object>> nodes,
        List<Map<String, Object>> edges
) {
}
