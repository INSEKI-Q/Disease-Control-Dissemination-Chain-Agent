package com.zhanghanwen.epidemicchain;

import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.zhanghanwen.epidemicchain.auth.entity.AuditLog;
import com.zhanghanwen.epidemicchain.auth.mapper.AuditLogMapper;
import com.zhanghanwen.epidemicchain.importing.entity.ImportBatch;
import com.zhanghanwen.epidemicchain.importing.entity.SourceFile;
import com.zhanghanwen.epidemicchain.importing.mapper.ImportBatchMapper;
import com.zhanghanwen.epidemicchain.importing.mapper.SourceFileMapper;
import com.zhanghanwen.epidemicchain.importing.service.ImportStorageService;
import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.pdmodel.PDPage;
import org.apache.pdfbox.pdmodel.PDPageContentStream;
import org.apache.pdfbox.pdmodel.font.PDType1Font;
import org.apache.poi.ss.usermodel.Row;
import org.apache.poi.ss.usermodel.Sheet;
import org.apache.poi.ss.usermodel.Workbook;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.apache.poi.xwpf.usermodel.XWPFDocument;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.request.MockMultipartHttpServletRequestBuilder;

import java.io.ByteArrayOutputStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class ImportApiIntegrationTest {

    static {
        Path cache = Path.of("target", ".pdfbox-cache").toAbsolutePath();
        try {
            Files.createDirectories(cache);
            System.setProperty("pdfbox.fontcache", cache.toString());
        } catch (Exception ignored) {
            // 字体缓存不可写不影响文本抽取断言。
        }
    }

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private ImportBatchMapper importBatchMapper;

    @Autowired
    private SourceFileMapper sourceFileMapper;

    @Autowired
    private AuditLogMapper auditLogMapper;

    @Autowired
    private ImportStorageService storageService;

    @Test
    void uploadXlsxParsesMultipleSheetsAndArchivesFiles() throws Exception {
        String token = token("data_admin", "Data@12345");
        String requestId = "req-" + UUID.randomUUID();
        String personCode = "P-" + UUID.randomUUID();
        String caseNo = "C-" + UUID.randomUUID();

        Map<String, SheetData> sheets = new LinkedHashMap<>();
        // 中文表头也支持，对应文档中“人员表”的中文字段名。
        sheets.put("人员表", new SheetData(
                List.of("人员业务编号", "性别", "年龄", "职业", "辖区编码"),
                List.of(
                        List.of(personCode + "-1", "M", "35", "职工", "330100"),
                        List.of(personCode + "-2", "F", "28", "教师", "330100")
                )
        ));
        sheets.put("病例表", new SheetData(
                List.of("case_no", "case_type", "clinical_severity", "onset_at", "diagnosis_at",
                        "isolation_start_at", "current_status"),
                List.of(List.of(caseNo, "CONFIRMED", "MILD", "2026-12-20 08:00", "2026-12-21 09:00",
                        "2026-12-21 10:00", "UNDER_TREATMENT"))
        ));

        byte[] xlsxBytes = xlsx(sheets);
        MvcResult result = upload(token, "batch.xlsx", xlsxBytes, requestId, "2026-12-26");
        assertThat(result.getResponse().getStatus()).isEqualTo(200);
        JsonNode body = json(result);
        assertThat(body.path("data").size()).isEqualTo(5);
        assertThat(body.path("data").path("totalRows").asInt()).isEqualTo(3);
        assertThat(body.path("data").path("successRows").asInt()).isEqualTo(3);
        assertThat(body.path("data").path("errorRows").asInt()).isZero();
        assertThat(body.path("data").path("errorList").size()).isZero();
        String batchNo = body.path("data").path("batchNo").asText();

        ImportBatch batch = importBatchMapper.selectOne(
                Wrappers.<ImportBatch>lambdaQuery().eq(ImportBatch::getBatchNo, batchNo)
        );
        assertThat(batch).isNotNull();
        assertThat(batch.getStatus()).isEqualTo("PARSED");
        assertThat(batch.getFileCount()).isEqualTo(1);
        assertThat(batch.getUploadedBy()).isEqualTo(2L);
        assertThat(batch.getSourceOrg()).isEqualTo("区疾控中心");
        assertThat(batch.getDiseaseCode()).isEqualTo("COVID19");
        assertThat(batch.getDataDate()).hasToString("2026-12-26");
        assertThat(batch.getErrorFilePath()).isNull();

        List<SourceFile> files = sourceFileMapper.selectList(
                Wrappers.<SourceFile>lambdaQuery().eq(SourceFile::getBatchId, batch.getId())
        );
        assertThat(files).hasSize(1);
        SourceFile sourceFile = files.get(0);
        assertThat(sourceFile.getSourceType()).isEqualTo("XLSX");
        assertThat(sourceFile.getOriginalName()).isEqualTo("batch.xlsx");
        assertThat(sourceFile.getSha256()).hasSize(64);
        assertThat(sourceFile.getParseStatus()).isEqualTo("PARSED");
        Path stored = storageService.storageRoot().resolve(sourceFile.getStoragePath());
        assertThat(Files.exists(stored)).isTrue();
        assertThat(Files.readAllBytes(stored)).isEqualTo(xlsxBytes);
        assertThat(Files.exists(storageService.storageRoot().resolve("parsed").resolve(batchNo + ".json"))).isTrue();
        JsonNode parsedJson = objectMapper.readTree(
                Files.readString(storageService.storageRoot().resolve("parsed").resolve(batchNo + ".json"))
        );
        assertThat(parsedJson.path("datasets").size()).isEqualTo(2);
        assertThat(parsedJson.path("datasets").get(0).path("dataType").asText()).isEqualTo("person");

        Long auditCount = auditLogMapper.selectCount(
                Wrappers.<AuditLog>lambdaQuery()
                        .eq(AuditLog::getModule, "IMPORT")
                        .eq(AuditLog::getAction, "IMPORT_UPLOAD")
                        .eq(AuditLog::getObjectId, batchNo)
        );
        assertThat(auditCount).isEqualTo(1L);

        mockMvc.perform(get("/api/import/batches/{batchNo}", batchNo)
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.batchNo").value(batchNo))
                .andExpect(jsonPath("$.data.status").value("PARSED"))
                .andExpect(jsonPath("$.data.totalRows").value(3))
                .andExpect(jsonPath("$.data.successRows").value(3))
                .andExpect(jsonPath("$.data.errorRows").value(0))
                .andExpect(jsonPath("$.data.errorList").isArray());
    }

    @Test
    void uploadCsvAndWordAndPdfDocuments() throws Exception {
        String token = token("data_admin", "Data@12345");
        String caseNo = "CSV-" + UUID.randomUUID();
        String csv = "case_no,case_type,clinical_severity,onset_at,diagnosis_at,isolation_start_at,current_status\n"
                + caseNo + ",CONFIRMED,MILD,2026-12-20 08:00,2026-12-21 09:00,2026-12-21 10:00,UNDER_TREATMENT\n"
                + caseNo + "-2,SUSPECTED,UNKNOWN,,,,\n";
        MvcResult csvResult = upload(token, "cases.csv", csv.getBytes(StandardCharsets.UTF_8),
                "req-" + UUID.randomUUID(), "2026-12-26");
        assertThat(csvResult.getResponse().getStatus()).isEqualTo(200);
        assertThat(json(csvResult).path("data").path("totalRows").asInt()).isEqualTo(2);
        assertThat(json(csvResult).path("data").path("successRows").asInt()).isEqualTo(2);

        String docxText = "流行病学调查笔录\n访谈时间：2026年12月20日\n\n受访者自述近期无外地旅居史。";
        MvcResult docxResult = upload(token, "epi.docx", docx(docxText),
                "req-" + UUID.randomUUID(), "2026-12-26");
        assertThat(docxResult.getResponse().getStatus()).isEqualTo(200);
        assertThat(json(docxResult).path("data").path("totalRows").asInt()).isGreaterThanOrEqualTo(2);
        assertThat(json(docxResult).path("data").path("successRows").asInt()).isGreaterThanOrEqualTo(2);

        MvcResult pdfResult = upload(token, "epi.pdf", pdf("Field investigation note from page one."),
                "req-" + UUID.randomUUID(), "2026-12-26");
        assertThat(pdfResult.getResponse().getStatus()).isEqualTo(200);
        assertThat(json(pdfResult).path("data").path("totalRows").asInt()).isEqualTo(1);
        assertThat(json(pdfResult).path("data").path("successRows").asInt()).isEqualTo(1);
    }

    @Test
    void uploadInvalidFilesReturnsMappedErrors() throws Exception {
        String token = token("data_admin", "Data@12345");

        MvcResult empty = upload(token, "empty.xlsx", new byte[0], "req-" + UUID.randomUUID(), "2026-12-26");
        assertThat(empty.getResponse().getStatus()).isEqualTo(400);
        assertThat(empty.getResponse().getHeader("X-Biz-Code")).isEqualTo("IMPORT-4001");

        MvcResult badFormat = upload(token, "bad.xls", "not-an-xlsx".getBytes(StandardCharsets.UTF_8),
                "req-" + UUID.randomUUID(), "2026-12-26");
        assertThat(badFormat.getResponse().getStatus()).isEqualTo(400);
        assertThat(badFormat.getResponse().getHeader("X-Biz-Code")).isEqualTo("IMPORT-4002");

        MvcResult corrupt = upload(token, "corrupt.xlsx", "not-an-xlsx".getBytes(StandardCharsets.UTF_8),
                "req-" + UUID.randomUUID(), "2026-12-26");
        assertThat(corrupt.getResponse().getStatus()).isEqualTo(400);
        assertThat(corrupt.getResponse().getHeader("X-Biz-Code")).isEqualTo("IMPORT-4002");

        byte[] missingColumn = ("case_no,case_type,clinical_severity\n" + UUID.randomUUID()
                + ",CONFIRMED,MILD\n").getBytes(StandardCharsets.UTF_8);
        MvcResult missing = upload(token, "missing.csv", missingColumn, "req-" + UUID.randomUUID(), "2026-12-26");
        assertThat(missing.getResponse().getStatus()).isEqualTo(400);
        assertThat(missing.getResponse().getHeader("X-Biz-Code")).isEqualTo("IMPORT-4003");
        assertThat(json(missing).path("message").asText()).isEqualTo("缺少必填列");
    }

    @Test
    void repeatedRequestIsIdempotentAndSameFileWithNewRequestIsDuplicate() throws Exception {
        String token = token("data_admin", "Data@12345");
        String requestId = "req-" + UUID.randomUUID();
        String caseNo = "IDEM-" + UUID.randomUUID();
        byte[] content = ("case_no,case_type,clinical_severity,onset_at,diagnosis_at,isolation_start_at,current_status\n"
                + caseNo + ",CONFIRMED,MILD,2026-12-20 08:00,2026-12-21 09:00,2026-12-21 10:00,UNDER_TREATMENT\n")
                .getBytes(StandardCharsets.UTF_8);

        MvcResult first = upload(token, "idempotent.csv", content, requestId, "2026-12-26");
        MvcResult retry = upload(token, "idempotent.csv", content, requestId, "2026-12-26");
        assertThat(first.getResponse().getStatus()).isEqualTo(200);
        assertThat(retry.getResponse().getStatus()).isEqualTo(200);
        String batchNo = json(first).path("data").path("batchNo").asText();
        assertThat(json(retry).path("data").path("batchNo").asText()).isEqualTo(batchNo);
        assertThat(json(retry).path("data").path("totalRows").asInt())
                .isEqualTo(json(first).path("data").path("totalRows").asInt());

        ImportBatch batch = importBatchMapper.selectOne(
                Wrappers.<ImportBatch>lambdaQuery().eq(ImportBatch::getBatchNo, batchNo)
        );
        Long batchCount = importBatchMapper.selectCount(
                Wrappers.<ImportBatch>lambdaQuery().eq(ImportBatch::getBatchNo, batchNo)
        );
        assertThat(batchCount).isEqualTo(1L);
        assertThat(batch).isNotNull();

        MvcResult duplicateFile = upload(token, "idempotent-again.csv", content,
                "req-" + UUID.randomUUID(), "2026-12-26");
        assertThat(duplicateFile.getResponse().getStatus()).isEqualTo(409);
        assertThat(duplicateFile.getResponse().getHeader("X-Biz-Code")).isEqualTo("IMPORT-4091");
    }

    @Test
    void uploadAndBatchQueryRequireImportPermission() throws Exception {
        String reviewerToken = token("reviewer", "Review@12345");
        byte[] csv = ("case_no,case_type,clinical_severity,onset_at,diagnosis_at,isolation_start_at,current_status\n"
                + "NO-" + UUID.randomUUID() + ",CONFIRMED,MILD,,,,UNDER_TREATMENT\n").getBytes(StandardCharsets.UTF_8);

        MvcResult forbidden = upload(reviewerToken, "forbidden.csv", csv,
                "req-" + UUID.randomUUID(), "2026-12-26");
        assertThat(forbidden.getResponse().getStatus()).isEqualTo(403);
        assertThat(forbidden.getResponse().getHeader("X-Biz-Code")).isEqualTo("AUTH-4031");

        mockMvc.perform(multipart("/api/import/upload")
                        .file(mockFile("anonymous.csv", csv))
                        .param("sourceOrg", "区疾控中心")
                        .param("diseaseCode", "COVID19")
                        .param("dataDate", "2026-12-26")
                        .param("requestId", "req-" + UUID.randomUUID()))
                .andExpect(status().isUnauthorized());

        String dataToken = token("data_admin", "Data@12345");
        MvcResult notFound = mockMvc.perform(get("/api/import/batches/NO-SUCH-BATCH")
                        .header("Authorization", "Bearer " + dataToken))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value(404))
                .andReturn();
        assertThat(notFound.getResponse().getHeader("X-Biz-Code")).isEqualTo("IMPORT-4041");

        mockMvc.perform(get("/api/import/batches/NO-SUCH-BATCH")
                        .header("Authorization", "Bearer " + reviewerToken))
                .andExpect(status().isForbidden());
    }

    @Test
    void rowWithExtraCellsProducesErrorReport() throws Exception {
        String token = token("data_admin", "Data@12345");
        String csv = "case_no,case_type,clinical_severity,onset_at,diagnosis_at,isolation_start_at,current_status\n"
                + "OK-" + UUID.randomUUID() + ",CONFIRMED,MILD,,,,UNDER_TREATMENT\n"
                + "BAD-" + UUID.randomUUID() + ",CONFIRMED,MILD,,,,UNDER_TREATMENT,EXTRA\n";

        MvcResult result = upload(token, "row-error.csv", csv.getBytes(StandardCharsets.UTF_8),
                "req-" + UUID.randomUUID(), "2026-12-26");
        assertThat(result.getResponse().getStatus()).isEqualTo(200);
        JsonNode body = json(result);
        assertThat(body.path("data").path("totalRows").asInt()).isEqualTo(2);
        assertThat(body.path("data").path("successRows").asInt()).isEqualTo(1);
        assertThat(body.path("data").path("errorRows").asInt()).isEqualTo(1);
        assertThat(body.path("data").path("errorList").size()).isEqualTo(1);
        assertThat(body.path("data").path("errorList").get(0).path("message").asText())
                .isEqualTo("数据列数超过表头列数");
        String batchNo = body.path("data").path("batchNo").asText();

        ImportBatch batch = importBatchMapper.selectOne(
                Wrappers.<ImportBatch>lambdaQuery().eq(ImportBatch::getBatchNo, batchNo)
        );
        assertThat(batch.getErrorFilePath()).isNotNull();
        assertThat(Files.exists(storageService.storageRoot().resolve(batch.getErrorFilePath()))).isTrue();

        mockMvc.perform(get("/api/import/batches/{batchNo}", batchNo)
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.errorRows").value(1))
                .andExpect(jsonPath("$.data.errorList[0].message").value("数据列数超过表头列数"));
    }

    private MvcResult upload(
            String token,
            String filename,
            byte[] content,
            String requestId,
            String dataDate
    ) throws Exception {
        MockMultipartHttpServletRequestBuilder request = multipart("/api/import/upload");
        request.file(mockFile(filename, content));
        request.param("sourceOrg", "区疾控中心");
        request.param("diseaseCode", "COVID19");
        request.param("dataDate", dataDate);
        request.param("requestId", requestId);
        if (token != null) {
            request.header("Authorization", "Bearer " + token);
        }
        return mockMvc.perform(request).andReturn();
    }

    private MockMultipartFile mockFile(String filename, byte[] content) {
        String contentType = filename.endsWith(".pdf") ? "application/pdf"
                : filename.endsWith(".docx")
                ? "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                : filename.endsWith(".xlsx")
                ? "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                : "text/csv";
        return new MockMultipartFile("file", filename, contentType, content);
    }

    private MvcResult login(String username, String password) throws Exception {
        return mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "username", username,
                                "password", password
                        ))))
                .andReturn();
    }

    private String token(String username, String password) throws Exception {
        MvcResult result = login(username, password);
        assertThat(result.getResponse().getStatus()).isEqualTo(200);
        return json(result).path("data").path("token").asText();
    }

    private JsonNode json(MvcResult result) throws Exception {
        return objectMapper.readTree(result.getResponse().getContentAsString(StandardCharsets.UTF_8));
    }

    private byte[] xlsx(Map<String, SheetData> sheets) throws Exception {
        try (Workbook workbook = new XSSFWorkbook(); ByteArrayOutputStream output = new ByteArrayOutputStream()) {
            for (Map.Entry<String, SheetData> entry : sheets.entrySet()) {
                Sheet sheet = workbook.createSheet(entry.getKey());
                Row header = sheet.createRow(0);
                for (int i = 0; i < entry.getValue().headers().size(); i++) {
                    header.createCell(i).setCellValue(entry.getValue().headers().get(i));
                }
                for (int r = 0; r < entry.getValue().rows().size(); r++) {
                    Row row = sheet.createRow(r + 1);
                    List<String> values = entry.getValue().rows().get(r);
                    for (int c = 0; c < values.size(); c++) {
                        row.createCell(c).setCellValue(values.get(c));
                    }
                }
            }
            workbook.write(output);
            return output.toByteArray();
        }
    }

    private byte[] docx(String text) throws Exception {
        try (XWPFDocument document = new XWPFDocument(); ByteArrayOutputStream output = new ByteArrayOutputStream()) {
            for (String paragraph : text.split("\\R")) {
                if (!paragraph.isBlank()) {
                    document.createParagraph().createRun().setText(paragraph);
                }
            }
            document.write(output);
            return output.toByteArray();
        }
    }

    private byte[] pdf(String text) throws Exception {
        try (PDDocument document = new PDDocument(); ByteArrayOutputStream output = new ByteArrayOutputStream()) {
            PDPage page = new PDPage();
            document.addPage(page);
            try (PDPageContentStream content = new PDPageContentStream(document, page)) {
                content.beginText();
                content.setFont(PDType1Font.HELVETICA, 12);
                content.newLineAtOffset(50, 700);
                content.showText(text);
                content.endText();
            }
            document.save(output);
            return output.toByteArray();
        }
    }

    private record SheetData(List<String> headers, List<List<String>> rows) {
    }
}
