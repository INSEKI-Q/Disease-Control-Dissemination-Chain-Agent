package com.zhanghanwen.epidemicchain.report.service;

import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.pdmodel.PDPage;
import org.apache.pdfbox.pdmodel.PDPageContentStream;
import org.apache.pdfbox.pdmodel.common.PDRectangle;
import org.apache.pdfbox.pdmodel.font.PDFont;
import org.apache.pdfbox.pdmodel.font.PDType0Font;
import org.apache.pdfbox.pdmodel.font.PDType1Font;
import org.apache.poi.ss.usermodel.Cell;
import org.apache.poi.ss.usermodel.Row;
import org.apache.poi.ss.usermodel.Sheet;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.apache.poi.xwpf.usermodel.XWPFDocument;
import org.apache.poi.xwpf.usermodel.XWPFParagraph;
import org.apache.poi.xwpf.usermodel.XWPFTable;
import org.apache.poi.xwpf.usermodel.XWPFTableRow;
import org.apache.poi.xwpf.usermodel.XWPFRun;
import org.springframework.stereotype.Component;

import java.io.File;
import java.io.IOException;
import java.io.OutputStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

/**
 * 模块13 报告生成器：把统一的 ReportDocument 写入 WORD/PDF/EXCEL 文件。
 */
@Component
public class ReportFileRenderer {

    public void write(ReportDocument document, String format, Path path) throws IOException {
        String normalized = format.toUpperCase(Locale.ROOT);
        switch (normalized) {
            case "WORD" -> writeWord(document, path);
            case "PDF" -> writePdf(document, path);
            case "EXCEL" -> writeExcel(document, path);
            default -> throw new IOException("Unsupported report format: " + format);
        }
    }

    private void writeWord(ReportDocument document, Path path) throws IOException {
        try (XWPFDocument word = new XWPFDocument();
             OutputStream output = Files.newOutputStream(path)) {
            XWPFParagraph title = word.createParagraph();
            XWPFRun titleRun = title.createRun();
            titleRun.setBold(true);
            titleRun.setFontSize(16);
            titleRun.setText(nullSafe(document.title()));
            for (String line : document.summary()) {
                word.createParagraph().createRun().setText(nullSafe(line));
            }
            for (ReportDocument.ReportSection section : document.sections()) {
                XWPFParagraph heading = word.createParagraph();
                XWPFRun run = heading.createRun();
                run.setBold(true);
                run.setText(nullSafe(section.title()));
                if (section.headers().isEmpty()) {
                    continue;
                }
                XWPFTable table = word.createTable(section.rows().size() + 1,
                        section.headers().size());
                fillWordRow(table.getRow(0), section.headers(), true);
                for (int i = 0; i < section.rows().size(); i++) {
                    fillWordRow(table.getRow(i + 1), section.rows().get(i), false);
                }
            }
            word.write(output);
        }
    }

    private void fillWordRow(XWPFTableRow row, List<String> values, boolean bold) {
        for (int i = 0; i < values.size(); i++) {
            if (i >= row.getTableCells().size()) {
                row.createCell();
            }
            XWPFRun run = row.getCell(i).getParagraphs().isEmpty()
                    ? row.getCell(i).addParagraph().createRun()
                    : row.getCell(i).getParagraphArray(0).createRun();
            run.setBold(bold);
            run.setText(nullSafe(values.get(i)));
        }
    }

    private void writeExcel(ReportDocument document, Path path) throws IOException {
        try (XSSFWorkbook workbook = new XSSFWorkbook();
             OutputStream output = Files.newOutputStream(path)) {
            Sheet summary = workbook.createSheet("摘要");
            int rowIndex = 0;
            Row titleRow = summary.createRow(rowIndex++);
            titleRow.createCell(0).setCellValue(nullSafe(document.title()));
            for (String line : document.summary()) {
                summary.createRow(rowIndex++).createCell(0).setCellValue(nullSafe(line));
            }
            for (int sectionIndex = 0; sectionIndex < document.sections().size(); sectionIndex++) {
                ReportDocument.ReportSection section = document.sections().get(sectionIndex);
                Sheet sheet = workbook.createSheet(safeSheetName(section.title(), sectionIndex));
                int current = 0;
                Row heading = sheet.createRow(current++);
                heading.createCell(0).setCellValue(nullSafe(section.title()));
                if (!section.headers().isEmpty()) {
                    Row header = sheet.createRow(current++);
                    for (int c = 0; c < section.headers().size(); c++) {
                        header.createCell(c).setCellValue(nullSafe(section.headers().get(c)));
                    }
                }
                for (List<String> values : section.rows()) {
                    Row row = sheet.createRow(current++);
                    for (int c = 0; c < values.size(); c++) {
                        row.createCell(c).setCellValue(nullSafe(values.get(c)));
                    }
                }
                for (int c = 0; c < Math.max(section.headers().size(), 1); c++) {
                    sheet.autoSizeColumn(Math.min(c, 20));
                }
            }
            workbook.write(output);
        }
    }

    private String safeSheetName(String title, int index) {
        String cleaned = nullSafe(title).replaceAll("[\\\\/?*\\[\\]:]", " ").trim();
        if (cleaned.isEmpty()) {
            cleaned = "数据";
        }
        String prefix = (index + 1) + "_";
        int max = 31 - prefix.length();
        return prefix + (cleaned.length() > max ? cleaned.substring(0, max) : cleaned);
    }

    private void writePdf(ReportDocument document, Path path) throws IOException {
        List<String> lines = new ArrayList<>();
        lines.add(document.title());
        lines.addAll(document.summary());
        for (ReportDocument.ReportSection section : document.sections()) {
            lines.add("");
            lines.add(section.title());
            if (!section.headers().isEmpty()) {
                lines.add(String.join(" | ", section.headers()));
            }
            for (List<String> row : section.rows()) {
                lines.add(String.join(" | ", row));
            }
        }
        try (PDDocument pdf = new PDDocument()) {
            PDFont font = loadPdfFont(pdf);
            boolean chineseFont = font instanceof PDType0Font;
            float fontSize = 10;
            float margin = 40;
            float y = 800;
            PDPage page = new PDPage(PDRectangle.A4);
            pdf.addPage(page);
            PDPageContentStream stream = new PDPageContentStream(pdf, page);
            try {
                for (String rawLine : lines) {
                    String text = rawLine == null ? "" : rawLine;
                    if (!chineseFont) {
                        text = asciiSafe(text);
                    }
                    List<String> wrapped = wrap(text, font, fontSize, PDRectangle.A4.getWidth() - margin * 2);
                    for (String line : wrapped) {
                        if (y < margin + 20) {
                            stream.close();
                            page = new PDPage(PDRectangle.A4);
                            pdf.addPage(page);
                            stream = new PDPageContentStream(pdf, page);
                            y = 800;
                        }
                        stream.beginText();
                        stream.setFont(font, fontSize);
                        stream.newLineAtOffset(margin, y);
                        stream.showText(line);
                        stream.endText();
                        y -= 14;
                    }
                    if (text.isEmpty()) {
                        y -= 6;
                    }
                }
            } finally {
                stream.close();
            }
            pdf.save(path.toFile());
        }
    }

    private PDFont loadPdfFont(PDDocument pdf) throws IOException {
        String windows = System.getenv("WINDIR");
        List<File> candidates = new ArrayList<>();
        if (windows != null) {
            candidates.add(new File(windows, "Fonts/simhei.ttf"));
        }
        candidates.add(new File("C:/Windows/Fonts/simhei.ttf"));
        candidates.add(new File("C:/Windows/Fonts/Deng.ttf"));
        for (File candidate : candidates) {
            if (candidate.isFile()) {
                return PDType0Font.load(pdf, candidate);
            }
        }
        return PDType1Font.HELVETICA;
    }

    private List<String> wrap(String text, PDFont font, float fontSize, float maxWidth) throws IOException {
        if (text.isEmpty()) {
            return List.of("");
        }
        List<String> lines = new ArrayList<>();
        StringBuilder current = new StringBuilder();
        for (int offset = 0; offset < text.length();) {
            int codePoint = text.codePointAt(offset);
            String character = new String(Character.toChars(codePoint));
            offset += Character.charCount(codePoint);
            String candidate = current.toString() + character;
            float width;
            try {
                width = font.getStringWidth(candidate) / 1000f * fontSize;
            } catch (IllegalArgumentException exception) {
                width = maxWidth + 1;
            }
            if (width > maxWidth && current.length() > 0) {
                lines.add(current.toString());
                current.setLength(0);
            }
            current.append(character);
        }
        if (current.length() > 0) {
            lines.add(current.toString());
        }
        return lines;
    }

    private String asciiSafe(String text) {
        StringBuilder builder = new StringBuilder(text.length());
        for (int i = 0; i < text.length(); i++) {
            char ch = text.charAt(i);
            builder.append(ch >= 32 && ch <= 126 ? ch : '?');
        }
        return builder.toString();
    }

    private String nullSafe(String value) {
        return value == null ? "" : value;
    }
}
