package com.zhanghanwen.epidemicchain.importing.service;

import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.zhanghanwen.epidemicchain.auth.security.LoginUser;
import com.zhanghanwen.epidemicchain.auth.security.SecurityUtils;
import com.zhanghanwen.epidemicchain.auth.service.AuditService;
import com.zhanghanwen.epidemicchain.auth.service.PermissionChecker;
import com.zhanghanwen.epidemicchain.common.HashUtils;
import com.zhanghanwen.epidemicchain.common.exception.ImportException;
import com.zhanghanwen.epidemicchain.importing.dto.ImportBatchResponse;
import com.zhanghanwen.epidemicchain.importing.dto.UploadImportFileResponse;
import com.zhanghanwen.epidemicchain.importing.entity.ImportBatch;
import com.zhanghanwen.epidemicchain.importing.entity.SourceFile;
import com.zhanghanwen.epidemicchain.importing.mapper.ImportBatchMapper;
import com.zhanghanwen.epidemicchain.importing.mapper.SourceFileMapper;
import com.zhanghanwen.epidemicchain.importing.parser.ImportFileParser;
import com.zhanghanwen.epidemicchain.importing.parser.ParsedImport;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.time.LocalDate;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/**
 * 模块3：文件上传、解析、导入批次、source_file 归档。
 * 不写任何人员/病例/轨迹等业务事实表，也不调用 Agent。
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class ImportService {

    private final ImportBatchMapper importBatchMapper;
    private final SourceFileMapper sourceFileMapper;
    private final ImportFileParser importFileParser;
    private final ImportStorageService storageService;
    private final AuditService auditService;
    private final PermissionChecker permissionChecker;

    @Transactional
    public UploadImportFileResponse uploadImportFile(
            MultipartFile file,
            String sourceOrg,
            String diseaseCode,
            LocalDate dataDate,
            String requestId
    ) {
        permissionChecker.requirePermission("data:import");
        LoginUser operator = SecurityUtils.currentUser();

        String normalizedRequestId = trim(requestId);
        if (normalizedRequestId == null || normalizedRequestId.isBlank()) {
            throw new ImportException(ImportException.MISSING_COLUMN, "缺少必填列");
        }
        String batchNo = generateBatchNo(operator.getId(), normalizedRequestId);
        ImportBatch existing = findByBatchNo(batchNo);
        if (existing != null) {
            // 同一用户、同一 requestId 的重试：不重复建档和归档，返回原批次结果。
            return uploadResponse(existing);
        }

        if (file == null || file.isEmpty()) {
            throw new ImportException(ImportException.FILE_EMPTY, "文件为空");
        }
        String normalizedSourceOrg = trim(sourceOrg);
        String normalizedDiseaseCode = trim(diseaseCode);
        if (normalizedSourceOrg == null || normalizedSourceOrg.isBlank()
                || normalizedDiseaseCode == null || normalizedDiseaseCode.isBlank()) {
            throw new ImportException(ImportException.MISSING_COLUMN, "缺少必填列");
        }
        if (normalizedSourceOrg.length() > 128 || normalizedDiseaseCode.length() > 32) {
            throw new ImportException(ImportException.MISSING_COLUMN, "缺少必填列");
        }

        String originalName = safeOriginalName(file.getOriginalFilename());
        String extension = extension(originalName);
        if (!isSupported(extension)) {
            throw new ImportException(ImportException.FORMAT_ERROR, "文件格式错误");
        }

        byte[] bytes;
        try {
            bytes = file.getBytes();
        } catch (IOException exception) {
            throw new ImportException(ImportException.IMPORT_FAILED, "导入失败");
        }
        if (bytes.length == 0) {
            throw new ImportException(ImportException.FILE_EMPTY, "文件为空");
        }

        String sha256 = HashUtils.sha256Hex(bytes);
        Long duplicate = sourceFileMapper.selectCount(
                Wrappers.<SourceFile>lambdaQuery().eq(SourceFile::getSha256, sha256)
        );
        if (duplicate != null && duplicate > 0) {
            throw new ImportException(ImportException.DUPLICATE, "重复导入");
        }

        ParsedImport parsed = importFileParser.parse(extension, bytes);
        if (parsed.isEmpty()) {
            throw new ImportException(ImportException.FILE_EMPTY, "文件为空");
        }

        String storagePath;
        String errorFilePath;
        try {
            storageService.storeParsed(batchNo, parsed);
            errorFilePath = storageService.storeErrorReport(batchNo, parsed.errorList());
            storagePath = storageService.storeSourceFile(batchNo, sha256, extension, bytes);
        } catch (Exception exception) {
            log.error("Import archive failed for batch={}", batchNo, exception);
            throw new ImportException(ImportException.IMPORT_FAILED, "导入失败");
        }

        ImportBatch batch = new ImportBatch();
        batch.setBatchNo(batchNo);
        batch.setSourceOrg(normalizedSourceOrg);
        batch.setDiseaseCode(normalizedDiseaseCode);
        batch.setDataDate(dataDate);
        batch.setFileCount(1);
        batch.setTotalRows(parsed.totalRows());
        batch.setSuccessRows(parsed.successRows());
        batch.setErrorRows(parsed.errorRows());
        batch.setStatus("PARSED");
        batch.setErrorFilePath(errorFilePath);
        batch.setUploadedBy(operator.getId());
        try {
            importBatchMapper.insert(batch);

            SourceFile sourceFile = new SourceFile();
            sourceFile.setBatchId(batch.getId());
            sourceFile.setSourceType(parsed.sourceType());
            sourceFile.setOriginalName(originalName);
            sourceFile.setSha256(sha256);
            sourceFile.setStoragePath(storagePath);
            sourceFile.setParseStatus("PARSED");
            sourceFileMapper.insert(sourceFile);
        } catch (RuntimeException exception) {
            log.error("Import batch persistence failed for batch={}", batchNo, exception);
            throw new ImportException(ImportException.IMPORT_FAILED, "导入失败");
        }

        Map<String, Object> after = new LinkedHashMap<>();
        after.put("batchNo", batchNo);
        after.put("sourceOrg", normalizedSourceOrg);
        after.put("diseaseCode", normalizedDiseaseCode);
        after.put("dataDate", dataDate == null ? null : dataDate.toString());
        after.put("fileCount", 1);
        after.put("totalRows", parsed.totalRows());
        after.put("successRows", parsed.successRows());
        after.put("errorRows", parsed.errorRows());
        after.put("status", "PARSED");
        after.put("originalName", originalName);
        after.put("sha256", sha256);
        auditService.recordImportSuccess("IMPORT_UPLOAD", batchNo, after);

        return new UploadImportFileResponse(
                batchNo,
                parsed.totalRows(),
                parsed.successRows(),
                parsed.errorRows(),
                parsed.errorList()
        );
    }

    public ImportBatchResponse getImportBatch(String batchNo) {
        permissionChecker.requirePermission("data:import");
        LoginUser operator = SecurityUtils.currentUser();
        String normalizedBatchNo = trim(batchNo);
        if (normalizedBatchNo == null || normalizedBatchNo.isBlank()) {
            throw new ImportException(ImportException.NOT_FOUND, "批次不存在");
        }
        ImportBatch batch = findByBatchNo(normalizedBatchNo);
        log.info("Import batch query: operatorId={} batchNo={} found={}",
                operator.getId(), normalizedBatchNo, batch != null);
        if (batch == null) {
            throw new ImportException(ImportException.NOT_FOUND, "批次不存在");
        }
        return new ImportBatchResponse(
                batch.getBatchNo(),
                batch.getStatus(),
                batch.getTotalRows(),
                batch.getSuccessRows(),
                batch.getErrorRows(),
                storageService.readErrorList(batch.getErrorFilePath())
        );
    }

    private UploadImportFileResponse uploadResponse(ImportBatch batch) {
        return new UploadImportFileResponse(
                batch.getBatchNo(),
                batch.getTotalRows(),
                batch.getSuccessRows(),
                batch.getErrorRows(),
                storageService.readErrorList(batch.getErrorFilePath())
        );
    }

    private ImportBatch findByBatchNo(String batchNo) {
        return importBatchMapper.selectOne(
                Wrappers.<ImportBatch>lambdaQuery().eq(ImportBatch::getBatchNo, batchNo)
        );
    }

    /**
     * import_batch 按文档没有 request_id 列；用“操作人 + requestId”的哈希生成稳定 batch_no，
     * 同一用户同一 requestId 的重试因此能查到原批次。
     */
    private String generateBatchNo(Long userId, String requestId) {
        String hash = HashUtils.sha256Hex(userId + "\n" + requestId)
                .substring(0, 20)
                .toUpperCase(Locale.ROOT);
        return "IB-" + userId + "-" + hash;
    }

    private String safeOriginalName(String name) {
        if (name == null || name.isBlank()) {
            return "upload";
        }
        String normalized = name.replace('\\', '/');
        int slash = normalized.lastIndexOf('/');
        return slash >= 0 ? normalized.substring(slash + 1) : normalized;
    }

    private String extension(String filename) {
        int dot = filename.lastIndexOf('.');
        return dot < 0 || dot == filename.length() - 1
                ? ""
                : filename.substring(dot + 1).toLowerCase(Locale.ROOT);
    }

    private boolean isSupported(String extension) {
        return switch (extension) {
            case "xlsx", "csv", "docx", "txt", "pdf" -> true;
            default -> false;
        };
    }

    private String trim(String value) {
        return value == null ? null : value.trim();
    }
}
