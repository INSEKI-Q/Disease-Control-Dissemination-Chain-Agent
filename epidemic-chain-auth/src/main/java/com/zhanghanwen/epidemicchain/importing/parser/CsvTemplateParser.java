package com.zhanghanwen.epidemicchain.importing.parser;

import com.zhanghanwen.epidemicchain.common.exception.ImportException;
import org.springframework.stereotype.Component;

import java.nio.ByteBuffer;
import java.nio.charset.CharacterCodingException;
import java.nio.charset.CodingErrorAction;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * CSV 固定模板解析器：支持引号、逗号、换行、BOM；仅做表头和行结构检查。
 */
@Component
public class CsvTemplateParser {

    public ParsedImport parse(byte[] bytes) {
        String text = decodeUtf8(bytes);
        if (text.startsWith("\uFEFF")) {
            text = text.substring(1);
        }
        List<List<String>> records = parseRecords(text);
        int headerIndex = -1;
        for (int i = 0; i < records.size(); i++) {
            if (!isBlank(records.get(i))) {
                headerIndex = i;
                break;
            }
        }
        if (headerIndex < 0) {
            throw new ImportException(ImportException.FILE_EMPTY, "文件为空");
        }

        List<String> headers = trimTrailingBlank(records.get(headerIndex));
        ImportTemplate.HeaderMapping mapping = ImportTemplate.inferByHeaders(headers)
                .orElseThrow(() -> new ImportException(ImportException.MISSING_COLUMN, "缺少必填列"));

        List<Map<String, String>> rows = new ArrayList<>();
        List<Map<String, Object>> errors = new ArrayList<>();
        int totalRows = 0;
        int successRows = 0;
        int errorRows = 0;

        for (int i = headerIndex + 1; i < records.size(); i++) {
            List<String> record = records.get(i);
            if (isBlank(record)) {
                continue;
            }
            totalRows++;
            if (hasExtraNonBlankCell(record, headers.size())) {
                errorRows++;
                Map<String, Object> error = new LinkedHashMap<>();
                error.put("rowNo", i + 1);
                error.put("message", "数据列数超过表头列数");
                errors.add(error);
            } else {
                successRows++;
                rows.add(mapping.rowAsMap(record));
            }
        }
        if (totalRows == 0) {
            throw new ImportException(ImportException.FILE_EMPTY, "文件为空");
        }

        ParsedDataset dataset = new ParsedDataset(
                mapping.template().code(),
                mapping.template().label(),
                null,
                mapping.template().requiredColumns(),
                rows
        );
        return new ParsedImport("CSV", List.of(dataset), List.of(), totalRows, successRows, errorRows, errors);
    }

    private String decodeUtf8(byte[] bytes) {
        try {
            return StandardCharsets.UTF_8.newDecoder()
                    .onMalformedInput(CodingErrorAction.REPORT)
                    .onUnmappableCharacter(CodingErrorAction.REPORT)
                    .decode(ByteBuffer.wrap(bytes))
                    .toString();
        } catch (CharacterCodingException exception) {
            throw new ImportException(ImportException.FORMAT_ERROR, "文件格式错误");
        }
    }

    /**
     * 课程级 CSV 状态机：逗号分隔、双引号转义（""），引号内允许换行。
     */
    private List<List<String>> parseRecords(String text) {
        List<List<String>> records = new ArrayList<>();
        List<String> row = new ArrayList<>();
        StringBuilder cell = new StringBuilder();
        boolean inQuotes = false;
        boolean cellStarted = false;

        for (int i = 0; i < text.length(); i++) {
            char ch = text.charAt(i);
            if (inQuotes) {
                if (ch == '"') {
                    if (i + 1 < text.length() && text.charAt(i + 1) == '"') {
                        cell.append('"');
                        i++;
                    } else {
                        inQuotes = false;
                    }
                } else {
                    cell.append(ch);
                }
                continue;
            }

            if (ch == '"' && cell.length() == 0) {
                inQuotes = true;
                cellStarted = true;
            } else if (ch == ',') {
                row.add(cell.toString());
                cell.setLength(0);
                cellStarted = true;
            } else if (ch == '\r' || ch == '\n') {
                if (ch == '\r' && i + 1 < text.length() && text.charAt(i + 1) == '\n') {
                    i++;
                }
                if (cellStarted || cell.length() > 0 || !row.isEmpty()) {
                    row.add(cell.toString());
                    records.add(row);
                    row = new ArrayList<>();
                    cell = new StringBuilder();
                    cellStarted = false;
                }
            } else {
                cell.append(ch);
                cellStarted = true;
            }
        }
        if (inQuotes) {
            throw new ImportException(ImportException.FORMAT_ERROR, "文件格式错误");
        }
        if (cellStarted || cell.length() > 0 || !row.isEmpty()) {
            row.add(cell.toString());
            records.add(row);
        }
        return records;
    }

    private boolean isBlank(List<String> row) {
        for (String value : row) {
            if (value != null && !value.isBlank()) {
                return false;
            }
        }
        return true;
    }

    private List<String> trimTrailingBlank(List<String> values) {
        List<String> copy = new ArrayList<>(values);
        while (!copy.isEmpty() && (copy.get(copy.size() - 1) == null || copy.get(copy.size() - 1).isBlank())) {
            copy.remove(copy.size() - 1);
        }
        return copy;
    }

    private boolean hasExtraNonBlankCell(List<String> record, int headerWidth) {
        for (int i = headerWidth; i < record.size(); i++) {
            String value = record.get(i);
            if (value != null && !value.isBlank()) {
                return true;
            }
        }
        return false;
    }
}
