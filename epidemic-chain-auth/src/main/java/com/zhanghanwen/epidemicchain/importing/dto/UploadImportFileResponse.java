package com.zhanghanwen.epidemicchain.importing.dto;

import java.util.List;
import java.util.Map;

/**
 * upload_import_file return：batchNo、totalRows、successRows、errorRows、errorList。
 */
public record UploadImportFileResponse(
        String batchNo,
        int totalRows,
        int successRows,
        int errorRows,
        List<Map<String, Object>> errorList
) {
}
