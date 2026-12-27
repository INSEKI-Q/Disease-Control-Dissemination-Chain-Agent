package com.zhanghanwen.epidemicchain.importing.dto;

import java.util.List;
import java.util.Map;

/**
 * get_import_batch return：batchNo、status、totalRows、successRows、errorRows、errorList。
 */
public record ImportBatchResponse(
        String batchNo,
        String status,
        int totalRows,
        int successRows,
        int errorRows,
        List<Map<String, Object>> errorList
) {
}
