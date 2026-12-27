package com.zhanghanwen.epidemicchain.importing.parser;

import com.zhanghanwen.epidemicchain.common.exception.ImportException;
import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.text.PDFTextStripper;
import org.apache.poi.xwpf.usermodel.IBodyElement;
import org.apache.poi.xwpf.usermodel.XWPFDocument;
import org.apache.poi.xwpf.usermodel.XWPFParagraph;
import org.apache.poi.xwpf.usermodel.XWPFTable;
import org.apache.poi.xwpf.usermodel.XWPFTableCell;
import org.apache.poi.xwpf.usermodel.XWPFTableRow;
import org.springframework.stereotype.Component;

import java.io.ByteArrayInputStream;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

/**
 * 文档解析器：Word（docx）/PDF（可复制文字）/TXT 的文本抽取与段落定位。
 * 文档内容不按七类表格模板映射，只输出带段落号/页码的文本块，供后续 Agent 预处理使用。
 */
@Component
public class DocumentParser {

    public ParsedImport parse(byte[] bytes, String extension) {
        String normalized = extension.toLowerCase(Locale.ROOT);
        List<DocumentBlock> blocks = switch (normalized) {
            case "docx" -> parseDocx(bytes);
            case "pdf" -> parsePdf(bytes);
            case "txt" -> parseTxt(bytes);
            default -> throw new ImportException(ImportException.FORMAT_ERROR, "文件格式错误");
        };
        if (blocks.isEmpty()) {
            throw new ImportException(ImportException.FILE_EMPTY, "文件为空");
        }
        ParsedDocument document = new ParsedDocument(normalized.toUpperCase(Locale.ROOT), blocks);
        return new ParsedImport(
                normalized.toUpperCase(Locale.ROOT),
                List.of(),
                List.of(document),
                blocks.size(),
                blocks.size(),
                0,
                List.of()
        );
    }

    private List<DocumentBlock> parseDocx(byte[] bytes) {
        try (XWPFDocument document = new XWPFDocument(new ByteArrayInputStream(bytes))) {
            List<DocumentBlock> blocks = new ArrayList<>();
            int paragraphNo = 1;
            for (IBodyElement element : document.getBodyElements()) {
                if (element instanceof XWPFParagraph paragraph) {
                    String text = paragraph.getText();
                    if (text != null && !text.isBlank()) {
                        blocks.add(new DocumentBlock(paragraphNo++, null, text.trim()));
                    }
                } else if (element instanceof XWPFTable table) {
                    for (XWPFTableRow row : table.getRows()) {
                        for (XWPFTableCell cell : row.getTableCells()) {
                            String text = cell.getText();
                            if (text != null && !text.isBlank()) {
                                blocks.add(new DocumentBlock(paragraphNo++, null, text.trim()));
                            }
                        }
                    }
                }
            }
            return blocks;
        } catch (Exception exception) {
            throw new ImportException(ImportException.FORMAT_ERROR, "文件格式错误");
        }
    }

    private List<DocumentBlock> parsePdf(byte[] bytes) {
        try (PDDocument document = PDDocument.load(new ByteArrayInputStream(bytes))) {
            List<DocumentBlock> blocks = new ArrayList<>();
            int paragraphNo = 1;
            for (int page = 1; page <= document.getNumberOfPages(); page++) {
                PDFTextStripper stripper = new PDFTextStripper();
                stripper.setSortByPosition(true);
                stripper.setStartPage(page);
                stripper.setEndPage(page);
                String text = stripper.getText(document);
                for (String chunk : splitParagraphs(text)) {
                    blocks.add(new DocumentBlock(paragraphNo++, page, chunk));
                }
            }
            return blocks;
        } catch (Exception exception) {
            throw new ImportException(ImportException.FORMAT_ERROR, "文件格式错误");
        }
    }

    private List<DocumentBlock> parseTxt(byte[] bytes) {
        String text = new String(bytes, StandardCharsets.UTF_8);
        List<DocumentBlock> blocks = new ArrayList<>();
        int paragraphNo = 1;
        for (String chunk : splitParagraphs(text)) {
            blocks.add(new DocumentBlock(paragraphNo++, null, chunk));
        }
        return blocks;
    }

    private List<String> splitParagraphs(String text) {
        List<String> chunks = new ArrayList<>();
        if (text == null) {
            return chunks;
        }
        for (String chunk : text.split("\\R\\s*\\R")) {
            String normalized = chunk.trim();
            if (!normalized.isEmpty()) {
                chunks.add(normalized);
            }
        }
        return chunks;
    }
}
