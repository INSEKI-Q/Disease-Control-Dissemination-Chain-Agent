package com.zhanghanwen.epidemicchain.importing.controller;

import com.zhanghanwen.epidemicchain.common.api.Result;
import com.zhanghanwen.epidemicchain.importing.dto.ImportBatchResponse;
import com.zhanghanwen.epidemicchain.importing.dto.UploadImportFileResponse;
import com.zhanghanwen.epidemicchain.importing.service.ImportService;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

import java.time.LocalDate;

/**
 * 模块3：upload_import_file 和 get_import_batch。
 */
@RestController
@RequestMapping("/api/import")
@RequiredArgsConstructor
public class ImportController {

    private final ImportService importService;

    @PostMapping("/upload")
    @PreAuthorize("hasAuthority('data:import')")
    public Result<UploadImportFileResponse> upload(
            @RequestParam(value = "file", required = false) MultipartFile file,
            @RequestParam(value = "sourceOrg", required = false) String sourceOrg,
            @RequestParam(value = "diseaseCode", required = false) String diseaseCode,
            @RequestParam(value = "dataDate", required = false)
            @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate dataDate,
            @RequestParam(value = "requestId", required = false) String requestId
    ) {
        return Result.success(importService.uploadImportFile(
                file, sourceOrg, diseaseCode, dataDate, requestId
        ));
    }

    @GetMapping("/batches/{batchNo}")
    @PreAuthorize("hasAuthority('data:import')")
    public Result<ImportBatchResponse> getBatch(@PathVariable String batchNo) {
        return Result.success(importService.getImportBatch(batchNo));
    }
}
