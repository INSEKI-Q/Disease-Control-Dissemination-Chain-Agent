package com.zhanghanwen.epidemicchain.importing.parser;

import java.util.List;
import java.util.Map;

/**
 * 解析结果。该 JSON 会额外归档到本地 parsed 文件，供后续模块/Agent 预处理使用；
 * 目前本模块不写入 any 业务事实表。
 */
public record ParsedImport(
        String sourceType,
        List<ParsedDataset> datasets,
        List<ParsedDocument> documents,
        int totalRows,
        int successRows,
        int errorRows,
        List<Map<String, Object>> errorList
) {
    public boolean isEmpty() {
        return totalRows == 0;
    }
}
