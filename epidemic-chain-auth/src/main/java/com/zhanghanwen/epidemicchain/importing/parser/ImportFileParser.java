package com.zhanghanwen.epidemicchain.importing.parser;

import com.zhanghanwen.epidemicchain.common.exception.ImportException;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.util.Locale;

/**
 * 按扩展名路由到 Excel/CSV/文档解析器。
 */
@Service
@RequiredArgsConstructor
public class ImportFileParser {

    private final ExcelTemplateParser excelTemplateParser;
    private final CsvTemplateParser csvTemplateParser;
    private final DocumentParser documentParser;

    public ParsedImport parse(String extension, byte[] bytes) {
        String normalized = extension == null ? "" : extension.toLowerCase(Locale.ROOT);
        return switch (normalized) {
            case "xlsx" -> excelTemplateParser.parse(bytes);
            case "csv" -> csvTemplateParser.parse(bytes);
            case "docx", "pdf", "txt" -> documentParser.parse(bytes, normalized);
            default -> throw new ImportException(ImportException.FORMAT_ERROR, "文件格式错误");
        };
    }
}
