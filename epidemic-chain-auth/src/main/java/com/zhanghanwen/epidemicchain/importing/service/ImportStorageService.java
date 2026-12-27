package com.zhanghanwen.epidemicchain.importing.service;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.zhanghanwen.epidemicchain.importing.config.ImportStorageProperties;
import com.zhanghanwen.epidemicchain.importing.parser.ParsedImport;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.nio.file.attribute.PosixFilePermissions;
import java.util.List;
import java.util.Map;

/**
 * 本地原始文件只读归档、解析结果 sidecar、错误报告。
 * 对应文档 source_file.storage_path / import_batch.error_file_path。
 */
@Service
public class ImportStorageService {

    private static final Logger log = LoggerFactory.getLogger(ImportStorageService.class);
    private static final TypeReference<List<Map<String, Object>>> ERROR_LIST_TYPE = new TypeReference<>() {
    };

    private final Path root;
    private final ObjectMapper objectMapper;

    public ImportStorageService(ImportStorageProperties properties, ObjectMapper objectMapper) {
        this.root = Paths.get(properties.getStorageRoot()).toAbsolutePath().normalize();
        this.objectMapper = objectMapper;
    }

    public String storeSourceFile(String batchNo, String sha256, String extension, byte[] bytes) {
        try {
            Path directory = root.resolve("source").resolve(batchNo);
            Files.createDirectories(directory);
            Path file = directory.resolve(sha256 + "." + extension);
            Files.write(file, bytes);
            markReadOnly(file);
            return relative(file);
        } catch (IOException exception) {
            throw new IllegalStateException("原始文件归档失败", exception);
        }
    }

    /**
     * 解析后的 JSON 供后续 Agent 预处理使用；不属于业务事实表。
     */
    public String storeParsed(String batchNo, ParsedImport parsedImport) {
        try {
            Path directory = root.resolve("parsed");
            Files.createDirectories(directory);
            Path file = directory.resolve(batchNo + ".json");
            objectMapper.writerWithDefaultPrettyPrinter().writeValue(file.toFile(), parsedImport);
            markReadOnly(file);
            return relative(file);
        } catch (IOException exception) {
            throw new IllegalStateException("解析结果归档失败", exception);
        }
    }

    public String storeErrorReport(String batchNo, List<Map<String, Object>> errorList) {
        if (errorList == null || errorList.isEmpty()) {
            return null;
        }
        try {
            Path directory = root.resolve("error");
            Files.createDirectories(directory);
            Path file = directory.resolve(batchNo + ".json");
            objectMapper.writerWithDefaultPrettyPrinter().writeValue(file.toFile(), errorList);
            markReadOnly(file);
            return relative(file);
        } catch (IOException exception) {
            throw new IllegalStateException("错误报告归档失败", exception);
        }
    }

    public List<Map<String, Object>> readErrorList(String relativePath) {
        if (relativePath == null || relativePath.isBlank()) {
            return List.of();
        }
        Path file = resolve(relativePath);
        if (file == null || !Files.exists(file)) {
            log.warn("Import error report not found: {}", relativePath);
            return List.of();
        }
        try {
            return objectMapper.readValue(file.toFile(), ERROR_LIST_TYPE);
        } catch (IOException exception) {
            log.warn("Import error report unreadable: {}", relativePath);
            return List.of();
        }
    }

    public Path storageRoot() {
        return root;
    }

    private Path resolve(String relativePath) {
        Path candidate = root.resolve(relativePath).normalize();
        return candidate.startsWith(root) ? candidate : null;
    }

    private String relative(Path path) {
        return root.relativize(path).toString().replace('\\', '/');
    }

    private void markReadOnly(Path path) {
        try {
            Files.setPosixFilePermissions(path, PosixFilePermissions.fromString("r--r--r--"));
        } catch (Exception ignored) {
            path.toFile().setReadOnly();
        }
    }
}
