package com.zhanghanwen.epidemicchain;

import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.zhanghanwen.epidemicchain.auth.entity.UserPermission;
import com.zhanghanwen.epidemicchain.auth.mapper.UserPermissionMapper;
import com.zhanghanwen.epidemicchain.common.HashUtils;
import com.zhanghanwen.epidemicchain.importing.entity.ImportBatch;
import com.zhanghanwen.epidemicchain.importing.entity.SourceFile;
import com.zhanghanwen.epidemicchain.importing.mapper.ImportBatchMapper;
import com.zhanghanwen.epidemicchain.importing.mapper.SourceFileMapper;
import com.zhanghanwen.epidemicchain.query.entity.CandidateLink;
import com.zhanghanwen.epidemicchain.query.entity.CaseReport;
import com.zhanghanwen.epidemicchain.query.entity.ConfirmedLink;
import com.zhanghanwen.epidemicchain.query.entity.Person;
import com.zhanghanwen.epidemicchain.query.mapper.CandidateLinkMapper;
import com.zhanghanwen.epidemicchain.query.mapper.CaseReportMapper;
import com.zhanghanwen.epidemicchain.query.mapper.ConfirmedLinkMapper;
import com.zhanghanwen.epidemicchain.query.mapper.PersonMapper;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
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
class QueryApiIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private CaseReportMapper caseReportMapper;

    @Autowired
    private PersonMapper personMapper;

    @Autowired
    private SourceFileMapper sourceFileMapper;

    @Autowired
    private ImportBatchMapper importBatchMapper;

    @Autowired
    private CandidateLinkMapper candidateLinkMapper;

    @Autowired
    private ConfirmedLinkMapper confirmedLinkMapper;

    @Autowired
    private UserPermissionMapper userPermissionMapper;

    @Test
    void searchReturnsFactsSourceFilesCandidateLinksAndConfirmedLinksSeparately() throws Exception {
        String token = token("reviewer", "Review@12345");
        String uid = shortUid();
        ImportBatch batch = createBatch(2L);
        SourceFile sourceFile = createSourceFile(batch.getId());
        Person person = createPerson("P" + uid, "330100");
        CaseReport caseA = createCase("Q" + uid + "A", person.getId(), "330100", "VERIFIED",
                batch.getId(), sourceFile.getId());
        CaseReport caseB = createCase("Q" + uid + "B", person.getId(), "330100", "VERIFIED",
                batch.getId(), sourceFile.getId());

        CandidateLink activeCandidate = createCandidate("CAN" + uid + "A", caseA.getId(), caseB.getId(),
                "PENDING_REVIEW", "HIGH", 1);
        CandidateLink supersededCandidate = createCandidate("CAN" + uid + "B", caseA.getId(), caseB.getId(),
                "CONFIRMED", "GENERAL", 1);
        ConfirmedLink activeLink = createConfirmed("L" + uid + "A", activeCandidate.getId(),
                caseA.getId(), caseB.getId(), "ACTIVE", 1);
        ConfirmedLink supersededLink = createConfirmed("L" + uid + "B", supersededCandidate.getId(),
                caseA.getId(), caseB.getId(), "SUPERSEDED", 1);

        JsonNode body = search(token, Map.of(
                "search", Map.of("keyword", caseA.getCaseNo(), "regionCode", "330100"),
                "page", 1,
                "size", 20
        ));
        assertThat(body.path("code").asInt()).isEqualTo(200);
        JsonNode data = body.path("data");
        assertThat(data.path("total").asLong()).isEqualTo(1L);
        assertThat(data.path("page").asInt()).isEqualTo(1);
        assertThat(data.path("size").asInt()).isEqualTo(20);
        assertThat(data.path("records").size()).isEqualTo(1);

        JsonNode record = data.path("records").get(0);
        assertThat(record.path("caseNo").asText()).isEqualTo(caseA.getCaseNo());
        assertThat(record.path("personCode").asText()).isEqualTo(person.getPersonCode());
        assertThat(record.path("sourceFiles").size()).isEqualTo(1);
        assertThat(record.path("sourceFiles").get(0).path("originalName").asText()).isEqualTo("query-source.csv");
        assertThat(record.path("candidateLinks").size()).isEqualTo(2);
        assertThat(record.path("candidateLinks").get(0).path("candidateNo").asText())
                .isEqualTo(activeCandidate.getCandidateNo());
        assertThat(record.path("candidateLinks").get(0).path("status").asText()).isEqualTo("PENDING_REVIEW");

        // 默认只读 ACTIVE 正式主链，候选链单独放在 candidateLinks 中。
        assertThat(record.path("confirmedLinks").size()).isEqualTo(1);
        assertThat(record.path("confirmedLinks").get(0).path("linkNo").asText()).isEqualTo(activeLink.getLinkNo());
        assertThat(record.path("confirmedLinks").get(0).path("status").asText()).isEqualTo("ACTIVE");
        assertThat(record.path("confirmedLinks").get(0).path("sourceCaseNo").asText()).isEqualTo(caseA.getCaseNo());
        assertThat(record.path("confirmedLinks").get(0).path("targetCaseNo").asText()).isEqualTo(caseB.getCaseNo());
        assertThat(record.toString()).doesNotContain("测试查询人员");

        Map<String, Object> historyRequest = new LinkedHashMap<>();
        historyRequest.put("search", Map.of("keyword", caseA.getCaseNo()));
        historyRequest.put("includeHistory", true);
        JsonNode historyBody = search(token, historyRequest);
        JsonNode historyRecord = historyBody.path("data").path("records").get(0);
        assertThat(historyRecord.path("confirmedLinks").size()).isEqualTo(2);
        assertThat(historyRecord.path("confirmedLinks").findValuesAsText("status"))
                .containsExactlyInAnyOrder("ACTIVE", "SUPERSEDED");
        assertThat(historyRecord.path("confirmedLinks").findValuesAsText("linkNo"))
                .contains(activeLink.getLinkNo(), supersededLink.getLinkNo());

        // 查询之前和之后链路状态、版本均未变化。
        assertThat(confirmedLinkMapper.selectById(activeLink.getId()).getStatus()).isEqualTo("ACTIVE");
        assertThat(confirmedLinkMapper.selectById(supersededLink.getId()).getStatus()).isEqualTo("SUPERSEDED");
        assertThat(confirmedLinkMapper.selectById(supersededLink.getId()).getVersionNo()).isEqualTo(1);
        assertThat(activeCandidate.getVersionNo()).isEqualTo(1);
    }

    @Test
    void searchAppliesDataScopeFiltersSortingAndPaging() throws Exception {
        String uid = shortUid();
        String prefix = "Q" + uid;
        ImportBatch orgBatch = createBatch(2L); // 项目机构 CDC3301
        ImportBatch otherOrgBatch = createBatch(1L); // 系统管理员所属 CDC000
        SourceFile orgFile = createSourceFile(orgBatch.getId());
        SourceFile otherFile = createSourceFile(otherOrgBatch.getId());
        Person person = createPerson("P" + uid, "330100");

        CaseReport orgCase1 = createCase(prefix + "A", person.getId(), "330100", "VERIFIED",
                orgBatch.getId(), orgFile.getId());
        createCase(prefix + "B", person.getId(), "330100", "DRAFT",
                orgBatch.getId(), orgFile.getId());
        CaseReport regionOnlyOtherOrg = createCase(prefix + "C", person.getId(), "320100", "VERIFIED",
                otherOrgBatch.getId(), otherFile.getId());
        createCase(prefix + "D", person.getId(), "330100", "VERIFIED",
                otherOrgBatch.getId(), otherFile.getId());

        // reviewer：辖区 330100，看到 A/B/D，看不到 320100 的 C；page size=1 验证分页。
        String reviewerToken = token("reviewer", "Review@12345");
        JsonNode reviewerPage1 = search(reviewerToken, Map.of(
                "search", Map.of("keyword", prefix),
                "page", 1,
                "size", 1,
                "sortBy", "caseNo",
                "sortOrder", "ASC"
        ));
        assertThat(reviewerPage1.path("data").path("total").asLong()).isEqualTo(3L);
        assertThat(reviewerPage1.path("data").path("records").size()).isEqualTo(1);
        assertThat(reviewerPage1.path("data").path("records").get(0).path("caseNo").asText())
                .isEqualTo(prefix + "A");
        JsonNode reviewerPage2 = search(reviewerToken, Map.of(
                "search", Map.of("keyword", prefix),
                "page", 2,
                "size", 1
        ));
        assertThat(reviewerPage2.path("data").path("records").get(0).path("caseNo").asText())
                .isEqualTo(prefix + "B");

        // 请求其他辖区不会越权： reviewer 在 dataScope 之外返回空。
        JsonNode outsideRegion = search(reviewerToken, Map.of(
                "search", Map.of("keyword", prefix, "regionCode", "320100"),
                "page", 1,
                "size", 20
        ));
        assertThat(outsideRegion.path("data").path("total").asLong()).isZero();
        assertThat(outsideRegion.path("data").path("records").size()).isZero();

        // data_admin：机构 CDC3301，按来源导入批次的上传人机构过滤，只能看到 orgBatch 的 A/B。
        JsonNode orgBody = search(token("data_admin", "Data@12345"), Map.of(
                "search", Map.of("keyword", prefix),
                "page", 1,
                "size", 20
        ));
        assertThat(orgBody.path("data").path("total").asLong()).isEqualTo(2L);
        assertThat(orgBody.path("data").path("records").findValuesAsText("caseNo"))
                .containsExactlyInAnyOrder(prefix + "A", prefix + "B");

        // admin：全部数据范围，可看到其他机构/辖区，但 admin 的 query:read 权限也不能越过显式过滤。
        JsonNode allBody = search(token("admin", "Admin@12345"), Map.of(
                "search", Map.of("keyword", prefix, "caseType", "CONFIRMED", "dataStatus", "VERIFIED"),
                "page", 1,
                "size", 20
        ));
        assertThat(allBody.path("data").path("total").asLong()).isEqualTo(3L);
        assertThat(allBody.path("data").path("records").findValuesAsText("caseNo"))
                .contains(regionOnlyOtherOrg.getCaseNo(), orgCase1.getCaseNo(), prefix + "D");

        // 时间范围（按发病时间）与排序。
        JsonNode rangeBody = search(reviewerToken, Map.of(
                "search", Map.of("keyword", prefix,
                        "onsetStart", "2026-12-20T00:00:00",
                        "onsetEnd", "2026-12-20T23:59:59"),
                "page", 1,
                "size", 20,
                "sortBy", "onsetAt",
                "sortOrder", "DESC"
        ));
        assertThat(rangeBody.path("data").path("total").asLong()).isEqualTo(3L);
    }

    @Test
    void searchValidatesParametersAndRequiresAuthenticationAndQueryRead() throws Exception {
        String reviewerToken = token("reviewer", "Review@12345");
        postSearch(reviewerToken, Map.of("search", Map.of(), "page", 0, "size", 20))
                .andExpect(status().isBadRequest())
                .andExpect(header().string("X-Biz-Code", "QUERY-4001"));
        postSearch(reviewerToken, Map.of("search", Map.of(), "page", 1, "size", 101))
                .andExpect(status().isBadRequest())
                .andExpect(header().string("X-Biz-Code", "QUERY-4001"));
        postSearch(reviewerToken, Map.of(
                "search", Map.of("onsetStart", "2026-12-21T00:00:00", "onsetEnd", "2026-12-20T00:00:00"),
                "page", 1,
                "size", 20))
                .andExpect(status().isBadRequest())
                .andExpect(header().string("X-Biz-Code", "QUERY-4001"));

        mockMvc.perform(post("/api/query/cases/search")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("search", Map.of(), "page", 1, "size", 20))))
                .andExpect(status().isUnauthorized());

        // 创建一个审计人员；移除 query:read 后，旧 token 的下一次请求立即无权限。
        String adminToken = token("admin", "Admin@12345");
        String username = "query_noauth_" + shortUid();
        MvcResult create = mockMvc.perform(post("/api/admin/users")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "username", username,
                                "realName", "无查询权限测试",
                                "orgCode", "CDC3301",
                                "initialPassword", "Query@12345",
                                "roleCode", "审计人员",
                                "dataScope", "全部"
                        ))))
                .andExpect(status().isOk())
                .andReturn();
        long userId = objectMapper.readTree(create.getResponse().getContentAsString(StandardCharsets.UTF_8))
                .path("data").path("userId").asLong();
        userPermissionMapper.delete(Wrappers.<UserPermission>lambdaQuery()
                .eq(UserPermission::getUserId, userId)
                .eq(UserPermission::getPermissionCode, "query:read"));
        String noQueryToken = token(username, "Query@12345");
        postSearch(noQueryToken, Map.of("search", Map.of(), "page", 1, "size", 20))
                .andExpect(status().isForbidden())
                .andExpect(header().string("X-Biz-Code", "AUTH-4031"));
    }

    @Test
    void searchReturnsEmptyListWhenNoCaseMatchesAndDoesNotWriteFacts() throws Exception {
        String token = token("auditor", "Audit@12345");
        long casesBefore = caseReportMapper.selectCount(null);
        long candidatesBefore = candidateLinkMapper.selectCount(null);
        long confirmedBefore = confirmedLinkMapper.selectCount(null);
        JsonNode body = search(token, Map.of(
                "search", Map.of("keyword", "NO-SUCH-CASE-" + UUID.randomUUID()),
                "page", 1,
                "size", 20
        ));
        assertThat(body.path("code").asInt()).isEqualTo(200);
        assertThat(body.path("data").path("total").asLong()).isZero();
        assertThat(body.path("data").path("records").size()).isZero();
        assertThat(caseReportMapper.selectCount(null)).isEqualTo(casesBefore);
        assertThat(candidateLinkMapper.selectCount(null)).isEqualTo(candidatesBefore);
        assertThat(confirmedLinkMapper.selectCount(null)).isEqualTo(confirmedBefore);
    }

    private JsonNode search(String token, Map<String, Object> request) throws Exception {
        MvcResult result = postSearch(token, request)
                .andExpect(status().isOk())
                .andReturn();
        return objectMapper.readTree(result.getResponse().getContentAsString(StandardCharsets.UTF_8));
    }

    private org.springframework.test.web.servlet.ResultActions postSearch(
            String token,
            Map<String, Object> request
    ) throws Exception {
        return mockMvc.perform(post("/api/query/cases/search")
                .header("Authorization", "Bearer " + token)
                .contentType(MediaType.APPLICATION_JSON)
                .content(objectMapper.writeValueAsString(request)));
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

    private ImportBatch createBatch(long uploadedBy) {
        ImportBatch batch = new ImportBatch();
        batch.setBatchNo("QB-" + UUID.randomUUID());
        batch.setSourceOrg("查询测试来源");
        batch.setDiseaseCode("COVID19");
        batch.setDataDate(LocalDate.of(2026, 12, 26));
        batch.setFileCount(1);
        batch.setTotalRows(0);
        batch.setSuccessRows(0);
        batch.setErrorRows(0);
        batch.setStatus("PARSED");
        batch.setUploadedBy(uploadedBy);
        importBatchMapper.insert(batch);
        return batch;
    }

    private SourceFile createSourceFile(long batchId) {
        SourceFile file = new SourceFile();
        file.setBatchId(batchId);
        file.setSourceType("CSV");
        file.setOriginalName("query-source.csv");
        file.setSha256(HashUtils.sha256Hex(UUID.randomUUID().toString()));
        file.setStoragePath("query-test/" + UUID.randomUUID() + ".csv");
        file.setParseStatus("PARSED");
        sourceFileMapper.insert(file);
        return file;
    }

    private Person createPerson(String personCode, String regionCode) {
        Person person = new Person();
        person.setPersonCode(personCode);
        person.setName("测试查询人员");
        person.setSex("M");
        person.setAge(35);
        person.setRegionCode(regionCode);
        personMapper.insert(person);
        return person;
    }

    private CaseReport createCase(
            String caseNo,
            long personId,
            String regionCode,
            String dataStatus,
            long batchId,
            long sourceFileId
    ) {
        CaseReport report = new CaseReport();
        report.setCaseNo(caseNo);
        report.setPersonId(personId);
        report.setCaseType("CONFIRMED");
        report.setClinicalSeverity("MILD");
        report.setOnsetAt(LocalDateTime.of(2026, 12, 20, 8, 0));
        report.setDiagnosisAt(LocalDateTime.of(2026, 12, 21, 9, 0));
        report.setReportAt(LocalDateTime.of(2026, 12, 21, 10, 0));
        report.setIsolationStartAt(LocalDateTime.of(2026, 12, 21, 10, 0));
        report.setCurrentStatus("UNDER_TREATMENT");
        report.setVaccineDoses(2);
        report.setRegionCode(regionCode);
        report.setSourceFileId(sourceFileId);
        report.setImportBatchId(batchId);
        report.setDataStatus(dataStatus);
        caseReportMapper.insert(report);
        return report;
    }

    private CandidateLink createCandidate(
            String candidateNo,
            long sourceCaseId,
            long targetCaseId,
            String status,
            String riskLevel,
            int versionNo
    ) {
        CandidateLink link = new CandidateLink();
        link.setTaskId(1L);
        link.setCandidateNo(candidateNo);
        link.setSourceCaseId(sourceCaseId);
        link.setTargetCaseId(targetCaseId);
        link.setRelationType("PERSON_TO_PERSON");
        link.setRiskLevel(riskLevel);
        link.setRiskScore(new BigDecimal("88.50"));
        link.setSuggestedGeneration(1);
        link.setExposureStart(LocalDateTime.of(2026, 12, 19, 18, 0));
        link.setExposureEnd(LocalDateTime.of(2026, 12, 19, 20, 0));
        link.setEvidenceJson("[]");
        link.setRuleHitsJson("[]");
        link.setCounterEvidenceJson("[]");
        link.setModelReason("查询测试候选链");
        link.setModelConfidence(new BigDecimal("80.00"));
        link.setStatus(status);
        link.setVersionNo(versionNo);
        candidateLinkMapper.insert(link);
        return link;
    }

    private ConfirmedLink createConfirmed(
            String linkNo,
            long sourceCandidateId,
            long sourceCaseId,
            long targetCaseId,
            String status,
            int versionNo
    ) {
        ConfirmedLink link = new ConfirmedLink();
        link.setLinkNo(linkNo);
        link.setSourceCaseId(sourceCaseId);
        link.setTargetCaseId(targetCaseId);
        link.setRelationType("PERSON_TO_PERSON");
        link.setGeneration(1);
        link.setExposureStart(LocalDateTime.of(2026, 12, 19, 18, 0));
        link.setExposureEnd(LocalDateTime.of(2026, 12, 19, 20, 0));
        link.setContactMode("CLOSE");
        link.setDurationMinutes(30);
        link.setFinalRiskLevel("HIGH");
        link.setEvidenceSummary("查询测试正式链");
        link.setSourceCandidateId(sourceCandidateId);
        link.setConfirmedBy(3L);
        link.setExpertApprovedBy(4L);
        link.setConfirmedAt(LocalDateTime.of(2026, 12, 22, 9, 0));
        link.setVersionNo(versionNo);
        link.setStatus(status);
        confirmedLinkMapper.insert(link);
        return link;
    }

    private String shortUid() {
        return UUID.randomUUID().toString().replace("-", "").substring(0, 12);
    }
}
