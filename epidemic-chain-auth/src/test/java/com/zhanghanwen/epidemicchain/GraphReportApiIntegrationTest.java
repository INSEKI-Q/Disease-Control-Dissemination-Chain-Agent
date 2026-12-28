package com.zhanghanwen.epidemicchain;

import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.zhanghanwen.epidemicchain.auth.entity.AuditLog;
import com.zhanghanwen.epidemicchain.auth.entity.SysUser;
import com.zhanghanwen.epidemicchain.auth.entity.UserPermission;
import com.zhanghanwen.epidemicchain.auth.mapper.AuditLogMapper;
import com.zhanghanwen.epidemicchain.auth.mapper.SysUserMapper;
import com.zhanghanwen.epidemicchain.auth.mapper.UserPermissionMapper;
import com.zhanghanwen.epidemicchain.importing.entity.ImportBatch;
import com.zhanghanwen.epidemicchain.importing.mapper.ImportBatchMapper;
import com.zhanghanwen.epidemicchain.query.entity.CandidateLink;
import com.zhanghanwen.epidemicchain.query.entity.CaseReport;
import com.zhanghanwen.epidemicchain.query.entity.ConfirmedLink;
import com.zhanghanwen.epidemicchain.query.entity.Person;
import com.zhanghanwen.epidemicchain.query.mapper.CandidateLinkMapper;
import com.zhanghanwen.epidemicchain.query.mapper.CaseReportMapper;
import com.zhanghanwen.epidemicchain.query.mapper.ConfirmedLinkMapper;
import com.zhanghanwen.epidemicchain.query.mapper.PersonMapper;
import com.zhanghanwen.epidemicchain.report.entity.ReportRecord;
import com.zhanghanwen.epidemicchain.report.mapper.ReportRecordMapper;
import com.zhanghanwen.epidemicchain.report.service.ReportGenerationLock;
import com.zhanghanwen.epidemicchain.review.entity.ReviewRecord;
import com.zhanghanwen.epidemicchain.review.entity.Venue;
import com.zhanghanwen.epidemicchain.review.mapper.ReviewRecordMapper;
import com.zhanghanwen.epidemicchain.review.mapper.VenueMapper;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.ResultActions;

import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class GraphReportApiIntegrationTest {

    @Autowired
    private MockMvc mockMvc;
    @Autowired
    private ObjectMapper objectMapper;
    @Autowired
    private ImportBatchMapper importBatchMapper;
    @Autowired
    private PersonMapper personMapper;
    @Autowired
    private CaseReportMapper caseReportMapper;
    @Autowired
    private CandidateLinkMapper candidateLinkMapper;
    @Autowired
    private ConfirmedLinkMapper confirmedLinkMapper;
    @Autowired
    private VenueMapper venueMapper;
    @Autowired
    private ReviewRecordMapper reviewRecordMapper;
    @Autowired
    private ReportRecordMapper reportRecordMapper;
    @Autowired
    private AuditLogMapper auditLogMapper;
    @Autowired
    private SysUserMapper sysUserMapper;
    @Autowired
    private UserPermissionMapper userPermissionMapper;
    @Autowired
    private PasswordEncoder passwordEncoder;
    @Autowired
    private ReportGenerationLock reportGenerationLock;

    @Test
    void graphReturnsNodesAndCandidateConfirmedEdgesAndAppliesFilters() throws Exception {
        GraphFixture fixture = graphFixture();
        String reviewerToken = token("reviewer", "Review@12345");

        JsonNode body = postGraph(reviewerToken, Map.of("caseNo", fixture.caseB().getCaseNo()));
        assertThat(body.path("code").asInt()).isEqualTo(200);
        JsonNode data = body.path("data");
        assertThat(data.path("nodes").size()).isEqualTo(3);
        assertThat(data.path("edges").size()).isEqualTo(2);
        assertThat(data.path("nodes").findValuesAsText("caseNo"))
                .containsExactlyInAnyOrder(
                        fixture.caseA().getCaseNo(),
                        fixture.caseB().getCaseNo(),
                        fixture.caseC().getCaseNo()
                );

        JsonNode candidateEdge = findEdge(data.path("edges"), "CANDIDATE");
        assertThat(candidateEdge).isNotNull();
        assertThat(candidateEdge.path("edgeType").asText()).isEqualTo("CANDIDATE");
        assertThat(candidateEdge.path("lineStyle").asText()).isEqualTo("DASHED");
        assertThat(candidateEdge.path("sourceCaseNo").asText()).isEqualTo(fixture.caseA().getCaseNo());
        assertThat(candidateEdge.path("targetCaseNo").asText()).isEqualTo(fixture.caseB().getCaseNo());
        assertThat(candidateEdge.path("riskLevel").asText()).isEqualTo("HIGH");
        assertThat(candidateEdge.path("generation").asInt()).isEqualTo(1);
        assertThat(candidateEdge.path("venueCode").asText()).isEqualTo(fixture.venue().getVenueCode());
        assertThat(candidateEdge.path("evidenceRefs").size()).isEqualTo(2);
        assertThat(candidateEdge.path("reviewRecords").size()).isEqualTo(1);

        JsonNode confirmedEdge = findEdge(data.path("edges"), "CONFIRMED");
        assertThat(confirmedEdge).isNotNull();
        assertThat(confirmedEdge.path("lineStyle").asText()).isEqualTo("SOLID");
        assertThat(confirmedEdge.path("sourceCaseNo").asText()).isEqualTo(fixture.caseB().getCaseNo());
        assertThat(confirmedEdge.path("targetCaseNo").asText()).isEqualTo(fixture.caseC().getCaseNo());
        assertThat(confirmedEdge.path("generation").asInt()).isEqualTo(2);
        assertThat(confirmedEdge.path("status").asText()).isEqualTo("ACTIVE");
        assertThat(confirmedEdge.path("evidenceSummary").asText()).contains("正式链证据");
        // status=CONFIRMED 的候选链本身、REJECTED 候选链都不混入图中。
        assertThat(data.path("edges").findValuesAsText("candidateNo"))
                .doesNotContain(fixture.candidateBc().getCandidateNo(),
                        fixture.rejectedAc().getCandidateNo());

        JsonNode highOnly = postGraph(reviewerToken, Map.of(
                "caseNo", fixture.caseB().getCaseNo(), "riskLevel", "HIGH"
        )).path("data");
        assertThat(highOnly.path("edges").size()).isEqualTo(1);
        assertThat(highOnly.path("edges").get(0).path("edgeType").asText()).isEqualTo("CANDIDATE");

        JsonNode generationOnly = postGraph(reviewerToken, Map.of(
                "caseNo", fixture.caseB().getCaseNo(), "generation", 2
        )).path("data");
        assertThat(generationOnly.path("edges").size()).isEqualTo(1);
        assertThat(generationOnly.path("edges").get(0).path("edgeType").asText()).isEqualTo("CONFIRMED");

        JsonNode timeOnly = postGraph(reviewerToken, Map.of(
                "caseNo", fixture.caseB().getCaseNo(),
                "startTime", "2026-12-20T10:00:00",
                "endTime", "2026-12-20T11:00:00"
        )).path("data");
        assertThat(timeOnly.path("edges").size()).isEqualTo(1);
        assertThat(timeOnly.path("edges").get(0).path("edgeType").asText()).isEqualTo("CANDIDATE");

        JsonNode venueOnly = postGraph(reviewerToken, Map.of(
                "caseNo", fixture.caseB().getCaseNo(),
                "venueCode", fixture.venue().getVenueCode()
        )).path("data");
        assertThat(venueOnly.path("edges").size()).isEqualTo(2);
    }

    @Test
    void graphEnforcesDataScopePermissionAndValidatesParameters() throws Exception {
        GraphFixture fixture = graphFixture();
        String reviewerToken = token("reviewer", "Review@12345");

        JsonNode outside = postGraph(reviewerToken, Map.of(
                "caseNo", fixture.outsideCase().getCaseNo()
        )).path("data");
        assertThat(outside.path("nodes").size()).isZero();
        assertThat(outside.path("edges").size()).isZero();
        assertThat(postGraph(reviewerToken, Map.of("caseNo", "NO-SUCH-CASE-" + shortUid()))
                .path("data").path("nodes").size()).isZero();

        postGraphExpecting(reviewerToken, Map.of("generation", 0),
                status().isBadRequest(), "GRAPH-4001");
        postGraphExpecting(reviewerToken, Map.of("riskLevel", "EXTREME"),
                status().isBadRequest(), "GRAPH-4001");
        Map<String, Object> badTime = new LinkedHashMap<>();
        badTime.put("startTime", "2026-12-20T12:00:00");
        badTime.put("endTime", "2026-12-20T10:00:00");
        postGraphExpecting(reviewerToken, badTime, status().isBadRequest(), "GRAPH-4001");

        mockMvc.perform(post("/api/graph/chains/query")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of())))
                .andExpect(status().isUnauthorized())
                .andExpect(header().string("X-Biz-Code", "AUTH-4012"));

        String noPermissionToken = createPlainUserAndLogin();
        postGraphExpecting(noPermissionToken, Map.of(), status().isForbidden(), "AUTH-4031");
    }

    @Test
    void exportReportProducesWordPdfExcelAndAuditRecords() throws Exception {
        GraphFixture fixture = graphFixture();
        String reviewerToken = token("reviewer", "Review@12345");

        for (String format : List.of("WORD", "PDF", "EXCEL")) {
            JsonNode response = exportSuccess(reviewerToken, Map.of(
                    "reportType", "CASE_REPORT",
                    "targetNo", fixture.caseB().getCaseNo(),
                    "format", format
            ));
            String reportNo = response.at("/data/reportNo").asText();
            String filePath = response.at("/data/filePath").asText();
            assertThat(reportNo).startsWith("RPT-");
            assertThat(response.at("/data/status").asText()).isEqualTo("GENERATED");
            assertThat(filePath).endsWith(switch (format) {
                case "WORD" -> ".docx";
                case "PDF" -> ".pdf";
                default -> ".xlsx";
            });
            Path path = Path.of(filePath);
            assertThat(Files.isRegularFile(path)).isTrue();
            assertThat(Files.size(path)).isPositive();
            byte[] head = Files.readAllBytes(path);
            if ("PDF".equals(format)) {
                assertThat(new String(head, 0, 4, StandardCharsets.US_ASCII)).isEqualTo("%PDF");
            } else {
                assertThat(new byte[]{head[0], head[1]}).containsExactly(0x50, 0x4B);
            }

            ReportRecord record = reportRecordMapper.selectOne(
                    Wrappers.<ReportRecord>lambdaQuery().eq(ReportRecord::getReportNo, reportNo)
            );
            assertThat(record).isNotNull();
            assertThat(record.getReportType()).isEqualTo("CASE");
            assertThat(record.getTargetNo()).isEqualTo(fixture.caseB().getCaseNo());
            assertThat(record.getFormat()).isEqualTo(format);
            assertThat(record.getStatus()).isEqualTo("GENERATED");
            assertThat(record.getGeneratedBy()).isEqualTo(3L);
            assertThat(record.getApprovedBy()).isNull();
            assertThat(record.getFilePath()).isEqualTo(filePath);
            assertThat(auditLogMapper.selectCount(
                    Wrappers.<AuditLog>lambdaQuery()
                            .eq(AuditLog::getModule, "REPORT")
                            .eq(AuditLog::getAction, "EXPORT_REPORT")
                            .eq(AuditLog::getObjectId, reportNo)
                            .eq(AuditLog::getResult, "SUCCESS")
            )).isEqualTo(1L);
        }
    }

    @Test
    void exportReportHandlesInvalidRequestMissingTargetScopeAndGeneratingLock() throws Exception {
        GraphFixture fixture = graphFixture();
        String reviewerToken = token("reviewer", "Review@12345");
        exportExpecting(reviewerToken, Map.of(
                "reportType", "CASE_REPORT",
                "targetNo", fixture.caseB().getCaseNo(),
                "format", "TXT"
        ), status().isBadRequest(), "REPORT-4001");
        exportExpecting(reviewerToken, Map.of(
                "reportType", "NO_SUCH_TYPE",
                "targetNo", fixture.caseB().getCaseNo(),
                "format", "WORD"
        ), status().isBadRequest(), "REPORT-4001");
        exportExpecting(reviewerToken, Map.of(
                "reportType", "CASE_REPORT",
                "targetNo", "NO-SUCH-CASE-" + shortUid(),
                "format", "WORD"
        ), status().isNotFound(), "REPORT-4041");
        exportExpecting(reviewerToken, Map.of(
                "reportType", "CASE_REPORT",
                "targetNo", fixture.outsideCase().getCaseNo(),
                "format", "WORD"
        ), status().isForbidden(), "AUTH-4031");

        boolean acquired = reportGenerationLock.tryAcquire(
                "CASE", fixture.caseB().getCaseNo(), "WORD"
        );
        assertThat(acquired).isTrue();
        try {
            exportExpecting(reviewerToken, Map.of(
                    "reportType", "CASE_REPORT",
                    "targetNo", fixture.caseB().getCaseNo(),
                    "format", "WORD"
            ), status().isConflict(), "REPORT-4091");
        } finally {
            reportGenerationLock.release("CASE", fixture.caseB().getCaseNo(), "WORD");
        }

        mockMvc.perform(post("/api/reports/export")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "reportType", "CASE_REPORT",
                                "targetNo", fixture.caseB().getCaseNo(),
                                "format", "WORD"
                        ))))
                .andExpect(status().isUnauthorized())
                .andExpect(header().string("X-Biz-Code", "AUTH-4012"));
    }

    @Test
    void overviewReportCanBeExportedWithoutTargetAndByBatchOrChain() throws Exception {
        GraphFixture fixture = graphFixture();
        String reviewerToken = token("reviewer", "Review@12345");
        JsonNode overview = exportSuccess(reviewerToken, Map.of(
                "reportType", "OVERVIEW",
                "format", "EXCEL"
        ));
        assertThat(overview.at("/data/status").asText()).isEqualTo("GENERATED");
        JsonNode caseReport = exportSuccess(reviewerToken, Map.of(
                "reportType", "CASE",
                "targetNo", fixture.caseB().getCaseNo(),
                "format", "WORD"
        ));
        assertThat(caseReport.at("/data/reportNo").asText()).startsWith("RPT-");
        JsonNode chainReport = exportSuccess(reviewerToken, Map.of(
                "reportType", "CHAIN_REPORT",
                "targetNo", fixture.confirmedLink().getLinkNo(),
                "format", "PDF"
        ));
        assertThat(chainReport.at("/data/status").asText()).isEqualTo("GENERATED");
    }

    private JsonNode findEdge(JsonNode edges, String edgeType) {
        for (JsonNode edge : edges) {
            if (edgeType.equals(edge.path("edgeType").asText())) {
                return edge;
            }
        }
        return null;
    }

    private GraphFixture graphFixture() {
        String uid = shortUid();
        ImportBatch batch = createBatch(2L);
        Person person = createPerson("GP" + uid, "330100");
        CaseReport caseA = createCase("GC" + uid + "A", person.getId(), "330100", batch.getId());
        CaseReport caseB = createCase("GC" + uid + "B", person.getId(), "330100", batch.getId());
        CaseReport caseC = createCase("GC" + uid + "C", person.getId(), "330100", batch.getId());
        CaseReport outside = createCase("GC" + uid + "D", person.getId(), "320100", batch.getId());
        Venue venue = createVenue("GV" + uid);

        CandidateLink candidateAb = createCandidate(
                "GCAND" + uid + "AB", caseA.getId(), caseB.getId(),
                "PENDING_REVIEW", "HIGH", 1, venue.getId(), "[\"TRK-G1\",\"TRK-G2\"]"
        );
        CandidateLink candidateBc = createCandidate(
                "GCAND" + uid + "BC", caseB.getId(), caseC.getId(),
                "CONFIRMED", "GENERAL", 2, venue.getId(), "[\"TRK-G3\"]"
        );
        CandidateLink rejectedAc = createCandidate(
                "GCAND" + uid + "AC", caseA.getId(), caseC.getId(),
                "REJECTED", "GENERAL", 1, null, "[]"
        );
        createCandidate(
                "GCAND" + uid + "DA", outside.getId(), caseA.getId(),
                "PENDING_REVIEW", "HIGH", 1, venue.getId(), "[\"TRK-OUT\"]"
        );
        ConfirmedLink confirmed = createConfirmed(
                "GLINK" + uid, candidateBc.getId(), caseB.getId(), caseC.getId(),
                2, "GENERAL", venue.getId()
        );
        ReviewRecord review = new ReviewRecord();
        review.setObjectType("CANDIDATE_LINK");
        review.setObjectId(candidateAb.getId());
        review.setStage("INITIAL");
        review.setAction("CONFIRM");
        review.setReviewerId(3L);
        review.setComment("图谱审核记录");
        review.setBeforeJson("{\"status\":\"PENDING_REVIEW\"}");
        review.setAfterJson("{\"status\":\"PENDING_REVIEW\"}");
        review.setResult("SUCCESS");
        reviewRecordMapper.insert(review);
        return new GraphFixture(batch, caseA, caseB, caseC, outside, venue,
                candidateAb, candidateBc, rejectedAc, confirmed);
    }

    private JsonNode postGraph(String token, Map<String, Object> body) throws Exception {
        MvcResult result = postGraphResult(token, body)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.code").value(200))
                .andReturn();
        return objectMapper.readTree(result.getResponse().getContentAsString(StandardCharsets.UTF_8));
    }

    private void postGraphExpecting(
            String token, Map<String, Object> body,
            org.springframework.test.web.servlet.ResultMatcher statusMatcher,
            String code
    ) throws Exception {
        postGraphResult(token, body)
                .andExpect(statusMatcher)
                .andExpect(header().string("X-Biz-Code", code));
    }

    private ResultActions postGraphResult(String token, Map<String, Object> body) throws Exception {
        return mockMvc.perform(post("/api/graph/chains/query")
                .header("Authorization", "Bearer " + token)
                .contentType(MediaType.APPLICATION_JSON)
                .content(objectMapper.writeValueAsString(body)));
    }

    private JsonNode exportSuccess(String token, Map<String, Object> body) throws Exception {
        MvcResult result = exportResult(token, body)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.code").value(200))
                .andReturn();
        return objectMapper.readTree(result.getResponse().getContentAsString(StandardCharsets.UTF_8));
    }

    private void exportExpecting(
            String token, Map<String, Object> body,
            org.springframework.test.web.servlet.ResultMatcher statusMatcher, String code
    ) throws Exception {
        exportResult(token, body)
                .andExpect(statusMatcher)
                .andExpect(header().string("X-Biz-Code", code));
    }

    private ResultActions exportResult(String token, Map<String, Object> body) throws Exception {
        return mockMvc.perform(post("/api/reports/export")
                .header("Authorization", "Bearer " + token)
                .contentType(MediaType.APPLICATION_JSON)
                .content(objectMapper.writeValueAsString(body)));
    }

    private ImportBatch createBatch(long uploadedBy) {
        ImportBatch batch = new ImportBatch();
        batch.setBatchNo("GRB-" + UUID.randomUUID());
        batch.setSourceOrg("图谱报告测试");
        batch.setDiseaseCode("COVID19");
        batch.setDataDate(LocalDate.of(2026, 12, 20));
        batch.setFileCount(1);
        batch.setTotalRows(3);
        batch.setSuccessRows(3);
        batch.setErrorRows(0);
        batch.setStatus("PARSED");
        batch.setUploadedBy(uploadedBy);
        importBatchMapper.insert(batch);
        return batch;
    }

    private Person createPerson(String personCode, String regionCode) {
        Person person = new Person();
        person.setPersonCode(personCode);
        person.setName("图谱报告测试人员");
        person.setSex("F");
        person.setAge(32);
        person.setRegionCode(regionCode);
        personMapper.insert(person);
        return person;
    }

    private CaseReport createCase(
            String caseNo, long personId, String regionCode, long batchId
    ) {
        CaseReport report = new CaseReport();
        report.setCaseNo(caseNo);
        report.setPersonId(personId);
        report.setCaseType("CONFIRMED");
        report.setClinicalSeverity("MILD");
        report.setOnsetAt(LocalDateTime.of(2026, 12, 20, 8, 0));
        report.setDiagnosisAt(LocalDateTime.of(2026, 12, 21, 9, 0));
        report.setCurrentStatus("UNDER_TREATMENT");
        report.setRegionCode(regionCode);
        report.setImportBatchId(batchId);
        report.setDataStatus("VERIFIED");
        caseReportMapper.insert(report);
        return report;
    }

    private Venue createVenue(String venueCode) {
        Venue venue = new Venue();
        venue.setVenueCode(venueCode);
        venue.setVenueName("图谱报告测试场所");
        venue.setVenueType("RESTAURANT");
        venueMapper.insert(venue);
        return venue;
    }

    private CandidateLink createCandidate(
            String candidateNo, long sourceId, long targetId, String status,
            String riskLevel, int generation, Long venueId, String evidenceJson
    ) {
        CandidateLink link = new CandidateLink();
        link.setTaskId(1L);
        link.setCandidateNo(candidateNo);
        link.setSourceCaseId(sourceId);
        link.setTargetCaseId(targetId);
        link.setRelationType("PERSON_TO_PERSON");
        link.setRiskLevel(riskLevel);
        link.setRiskScore(new BigDecimal("85.00"));
        link.setSuggestedGeneration(generation);
        link.setExposureStart(LocalDateTime.of(2026, 12, 20, 10, 0));
        link.setExposureEnd(LocalDateTime.of(2026, 12, 20, 12, 0));
        link.setVenueId(venueId);
        link.setEvidenceJson(evidenceJson);
        link.setRuleHitsJson("[\"RULE_TEST\"]");
        link.setCounterEvidenceJson("[\"COUNTER_TEST\"]");
        link.setModelReason("图谱报告测试模型理由");
        link.setModelConfidence(new BigDecimal("80.00"));
        link.setStatus(status);
        link.setVersionNo(1);
        candidateLinkMapper.insert(link);
        return link;
    }

    private ConfirmedLink createConfirmed(
            String linkNo, long sourceCandidateId, long sourceId, long targetId,
            int generation, String finalRiskLevel, Long venueId
    ) {
        ConfirmedLink link = new ConfirmedLink();
        link.setLinkNo(linkNo);
        link.setSourceCaseId(sourceId);
        link.setTargetCaseId(targetId);
        link.setRelationType("PERSON_TO_PERSON");
        link.setGeneration(generation);
        link.setExposureStart(LocalDateTime.of(2026, 12, 21, 10, 0));
        link.setExposureEnd(LocalDateTime.of(2026, 12, 21, 12, 0));
        link.setVenueId(venueId);
        link.setFinalRiskLevel(finalRiskLevel);
        link.setEvidenceSummary("正式链证据：两条轨迹在场所重叠");
        link.setSourceCandidateId(sourceCandidateId);
        link.setConfirmedBy(3L);
        link.setExpertApprovedBy(4L);
        link.setConfirmedAt(LocalDateTime.of(2026, 12, 22, 9, 0));
        link.setVersionNo(1);
        link.setStatus("ACTIVE");
        confirmedLinkMapper.insert(link);
        return link;
    }

    private String createPlainUserAndLogin() throws Exception {
        String username = "graphnoauth_" + shortUid();
        SysUser user = new SysUser();
        user.setUsername(username);
        user.setPasswordHash(passwordEncoder.encode("Graph@12345"));
        user.setRealName("无查询权限图谱测试");
        user.setOrgCode("CDC3301");
        user.setRegionCode("330100");
        user.setStatus("ACTIVE");
        sysUserMapper.insert(user);
        UserPermission permission = new UserPermission();
        permission.setUserId(user.getId());
        permission.setRoleCode("无查询权限测试");
        permission.setPermissionCode("test:noop");
        permission.setDataScope("330100");
        permission.setGrantedBy(1L);
        permission.setGrantedAt(LocalDateTime.now());
        permission.setStatus("ACTIVE");
        userPermissionMapper.insert(permission);
        return token(username, "Graph@12345");
    }

    private String token(String username, String password) throws Exception {
        MvcResult result = mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "username", username,
                                "password", password
                        ))))
                .andReturn();
        assertThat(result.getResponse().getStatus()).isEqualTo(200);
        return objectMapper.readTree(result.getResponse().getContentAsString(StandardCharsets.UTF_8))
                .path("data").path("token").asText();
    }

    private String shortUid() {
        return UUID.randomUUID().toString().replace("-", "").substring(0, 12).toUpperCase();
    }

    private record GraphFixture(
            ImportBatch batch,
            CaseReport caseA,
            CaseReport caseB,
            CaseReport caseC,
            CaseReport outsideCase,
            Venue venue,
            CandidateLink candidateAb,
            CandidateLink candidateBc,
            CandidateLink rejectedAc,
            ConfirmedLink confirmedLink
    ) {
    }
}
