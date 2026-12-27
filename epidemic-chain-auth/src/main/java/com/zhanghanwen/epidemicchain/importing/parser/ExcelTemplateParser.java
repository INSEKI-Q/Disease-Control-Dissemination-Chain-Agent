package com.zhanghanwen.epidemicchain.importing.parser;

import com.zhanghanwen.epidemicchain.common.exception.ImportException;
import org.apache.poi.ss.usermodel.Cell;
import org.apache.poi.ss.usermodel.DataFormatter;
import org.apache.poi.ss.usermodel.FormulaEvaluator;
import org.apache.poi.ss.usermodel.Row;
import org.apache.poi.ss.usermodel.Sheet;
import org.apache.poi.ss.usermodel.Workbook;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.springframework.stereotype.Component;

import java.io.ByteArrayInputStream;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;

/**
 * Excel 模板解析器：模板读取、字段映射、行级结构检查（不处理业务规则清洗）。
 */
@Component
public class ExcelTemplateParser {

    private static final int HEADER_SCAN_ROWS = 10;
    private static final List<String> IGNORED_SHEET_NAMES = List.of("说明", "模板说明", "readme", "README");

    public ParsedImport parse(byte[] bytes) {
        try (Workbook workbook = new XSSFWorkbook(new ByteArrayInputStream(bytes))) {
            DataFormatter formatter = new DataFormatter(Locale.CHINA);
            FormulaEvaluator evaluator = workbook.getCreationHelper().createFormulaEvaluator();
            List<ParsedDataset> datasets = new ArrayList<>();
            List<Map<String, Object>> errors = new ArrayList<>();
            int totalRows = 0;
            int successRows = 0;
            int errorRows = 0;

            for (int sheetIndex = 0; sheetIndex < workbook.getNumberOfSheets(); sheetIndex++) {
                Sheet sheet = workbook.getSheetAt(sheetIndex);
                if (sheet.getPhysicalNumberOfRows() == 0) {
                    continue;
                }
                Optional<ImportTemplate> byName = ImportTemplate.fromSheetName(sheet.getSheetName());
                if (byName.isEmpty() && isIgnoredSheet(sheet.getSheetName())) {
                    continue;
                }

                SheetTemplateHeader header = byName.isPresent()
                        ? findHeaderForTemplate(sheet, byName.get(), formatter, evaluator)
                        : findHeaderByInference(sheet, formatter, evaluator);
                if (header == null) {
                    if (byName.isPresent() || !isEmptySheet(sheet, formatter, evaluator)) {
                        throw missingColumn();
                    }
                    continue;
                }

                ParsedDataset dataset = new ParsedDataset(
                        header.mapping().template().code(),
                        header.mapping().template().label(),
                        sheet.getSheetName(),
                        header.mapping().template().requiredColumns(),
                        new ArrayList<>()
                );
                boolean sheetHasRows = false;
                for (int rowIndex = header.rowIndex() + 1; rowIndex <= sheet.getLastRowNum(); rowIndex++) {
                    Row row = sheet.getRow(rowIndex);
                    if (row == null || isBlankRow(row, formatter, evaluator)) {
                        continue;
                    }
                    sheetHasRows = true;
                    totalRows++;
                    List<String> values = rowValues(row, formatter, evaluator);
                    if (hasExtraNonBlankCells(row, values, header.headerWidth(), formatter, evaluator)) {
                        errorRows++;
                        errors.add(errorMap(sheet.getSheetName(), rowIndex + 1, "数据列数超过表头列数"));
                    } else {
                        successRows++;
                        dataset.rows().add(header.mapping().rowAsMap(values));
                    }
                }
                if (sheetHasRows) {
                    datasets.add(dataset);
                }
            }

            if (totalRows == 0) {
                throw new ImportException(ImportException.FILE_EMPTY, "文件为空");
            }
            return new ParsedImport("XLSX", datasets, List.of(), totalRows, successRows, errorRows, errors);
        } catch (ImportException exception) {
            throw exception;
        } catch (Exception exception) {
            throw new ImportException(ImportException.FORMAT_ERROR, "文件格式错误");
        }
    }

    private SheetTemplateHeader findHeaderForTemplate(
            Sheet sheet,
            ImportTemplate template,
            DataFormatter formatter,
            FormulaEvaluator evaluator
    ) {
        for (int i = 0; i <= Math.min(HEADER_SCAN_ROWS, sheet.getLastRowNum()); i++) {
            Row row = sheet.getRow(i);
            if (row == null) {
                continue;
            }
            List<String> values = rowValues(row, formatter, evaluator);
            List<String> headerCells = trimTrailingBlank(values);
            ImportTemplate.HeaderMapping mapping = template.mapHeader(headerCells);
            if (mapping.missingColumns().isEmpty() && !headerCells.isEmpty()) {
                return new SheetTemplateHeader(i, headerCells.size(), mapping);
            }
        }
        return null;
    }

    private SheetTemplateHeader findHeaderByInference(
            Sheet sheet,
            DataFormatter formatter,
            FormulaEvaluator evaluator
    ) {
        for (int i = 0; i <= Math.min(HEADER_SCAN_ROWS, sheet.getLastRowNum()); i++) {
            Row row = sheet.getRow(i);
            if (row == null) {
                continue;
            }
            List<String> headerCells = trimTrailingBlank(rowValues(row, formatter, evaluator));
            if (headerCells.isEmpty()) {
                continue;
            }
            Optional<ImportTemplate.HeaderMapping> inferred = ImportTemplate.inferByHeaders(headerCells);
            if (inferred.isPresent()) {
                return new SheetTemplateHeader(i, headerCells.size(), inferred.get());
            }
        }
        return null;
    }

    private List<String> rowValues(Row row, DataFormatter formatter, FormulaEvaluator evaluator) {
        List<String> values = new ArrayList<>();
        int last = Math.max(row.getLastCellNum(), 0);
        for (int i = 0; i < last; i++) {
            Cell cell = row.getCell(i, Row.MissingCellPolicy.RETURN_BLANK_AS_NULL);
            values.add(cell == null ? "" : formatter.formatCellValue(cell, evaluator));
        }
        return values;
    }

    private List<String> trimTrailingBlank(List<String> values) {
        List<String> copy = new ArrayList<>(values);
        while (!copy.isEmpty() && (copy.get(copy.size() - 1) == null || copy.get(copy.size() - 1).isBlank())) {
            copy.remove(copy.size() - 1);
        }
        return copy;
    }

    private boolean hasExtraNonBlankCells(
            Row row,
            List<String> values,
            int headerWidth,
            DataFormatter formatter,
            FormulaEvaluator evaluator
    ) {
        for (int i = headerWidth; i < values.size(); i++) {
            if (values.get(i) != null && !values.get(i).isBlank()) {
                return true;
            }
        }
        return false;
    }

    private boolean isBlankRow(Row row, DataFormatter formatter, FormulaEvaluator evaluator) {
        for (Cell cell : row) {
            if (cell != null && !formatter.formatCellValue(cell, evaluator).isBlank()) {
                return false;
            }
        }
        return true;
    }

    private boolean isEmptySheet(Sheet sheet, DataFormatter formatter, FormulaEvaluator evaluator) {
        for (Row row : sheet) {
            if (!isBlankRow(row, formatter, evaluator)) {
                return false;
            }
        }
        return true;
    }

    private boolean isIgnoredSheet(String sheetName) {
        String normalized = ImportTemplate.normalize(sheetName);
        return IGNORED_SHEET_NAMES.stream().anyMatch(name -> normalized.equals(ImportTemplate.normalize(name)));
    }

    private Map<String, Object> errorMap(String sheet, int rowNo, String message) {
        Map<String, Object> error = new LinkedHashMap<>();
        error.put("sheet", sheet);
        error.put("rowNo", rowNo);
        error.put("message", message);
        return error;
    }

    private ImportException missingColumn() {
        return new ImportException(ImportException.MISSING_COLUMN, "缺少必填列");
    }

    private record SheetTemplateHeader(
            int rowIndex,
            int headerWidth,
            ImportTemplate.HeaderMapping mapping
    ) {
    }
}
