package com.zhanghanwen.epidemicchain.importing.parser;

import java.util.List;
import java.util.Map;

public record ParsedDataset(
        String dataType,
        String label,
        String sheetName,
        List<String> headers,
        List<Map<String, String>> rows
) {
}
