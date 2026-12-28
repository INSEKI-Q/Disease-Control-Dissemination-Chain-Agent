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
import com.zhanghanwen.epidemicchain.review.entity.ExposureEvent;
import com.zhanghanwen.epidemicchain.review.entity.ReviewRecord;
import com.zhanghanwen.epidemicchain.review.entity.Venue;
import com.zhanghanwen.epidemicchain.review.mapper.ExposureEventMapper;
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
class ReviewApiIntegrationTest {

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
    private ReviewRecordMapper reviewRecordMapper;
    @Autowired
    private AuditLogMapper auditLogMapper;
    @Autowired
    private VenueMapper venueMapper;
    @Autowired
    private ExposureEventMapper exposureEventMapper;
    @Autowired
    private SysUserMapper sysUserMapper;
    @Autowired
    private UserPermissionMapper userPermissionMapper;
    @Autowired
    private PasswordEncoder passwordEncoder;

    @Test
    void initialConfirmThenExpertApproveWritesFormalChainAndAudit() throws Exception {
        Fixture fixture = fixture("330100", "HIGH");
        CandidateLink candidate = fixture.candidate();
        String reviewerToken = token("reviewer", "Review@12345");
        String expertToken = token("expert", "Expert@12345");

        JsonNode initial = submitSuccess(reviewerToken,
                request(candidate.getCandidateNo(), "INITIAL", "CONFIRM", null, "初审通过", null));
        assertThat(initial.at("/data/status").asText()).isEqualTo("INITIAL_APPROVED");
        assertThat(initial.at("/data/reviewId").asLong()).isPositive();
        assertThat(initial.at("/data/confirmedLinkNo").isNull()).isTrue();

        CandidateLink afterInitial = candidateLinkMapper.selectById(candidate.getId());
        assertThat(afterInitial.getStatus()).isEqualTo("INITIAL_APPROVED");
        assertThat(afterInitial.getVersionNo()).isEqualTo(2);
        assertThat(confirmedLinkMapper.selectCount(
                Wrappers.<ConfirmedLink>lambdaQuery()
                        .eq(ConfirmedLink::getSourceCandidateId, candidate.getId())
        )).isZero();

        List<ReviewRecord> initialRecords = reviewRecords(candidate.getId());
        assertThat(initialRecords).hasSize(1);
        assertThat(initialRecords.get(0).getResult()).isEqualTo("SUCCESS");
        assertThat(initialRecords.get(0).getStage()).isEqualTo("INITIAL");
        assertThat(initialRecords.get(0).getAction()).isEqualTo("CONFIRM");
        assertThat(initialRecords.get(0).getReviewerId()).isEqualTo(3L);
        assertThat(initialRecords.get(0).getBeforeJson()).contains("PENDING_REVIEW");
        assertThat(initialRecords.get(0).getAfterJson()).contains("INITIAL_APPROVED");

        Map<String, Object> finalFields = new LinkedHashMap<>();
        finalFields.put("generation", 2);
        finalFields.put("final_risk_level", "GENERAL");
        finalFields.put("evidence_summary", "终审确认：轨迹与证据支持该链路");
        JsonNode approved = submitSuccess(expertToken,
                request(candidate.getCandidateNo(), "EXPERT", "APPROVE",
                        finalFields, "同意", 2));
        assertThat(approved.at("/data/status").asText()).isEqualTo("CONFIRMED");
        long confirmedId = approved.at("/data/confirmedLinkNo").asLong();
        assertThat(confirmedId).isPositive();

        ConfirmedLink confirmed = confirmedLinkMapper.selectById(confirmedId);
        assertThat(confirmed).isNotNull();
        assertThat(confirmed.getStatus()).isEqualTo("ACTIVE");
        assertThat(confirmed.getLinkNo()).startsWith("LINK-");
        assertThat(confirmed.getSourceCandidateId()).isEqualTo(candidate.getId());
        assertThat(confirmed.getFinalRiskLevel()).isEqualTo("GENERAL");
        assertThat(confirmed.getGeneration()).isEqualTo(2);
        assertThat(confirmed.getEvidenceSummary()).contains("终审确认");
        assertThat(confirmed.getConfirmedBy()).isEqualTo(3L);
        assertThat(confirmed.getExpertApprovedBy()).isEqualTo(4L);

        CandidateLink finalCandidate = candidateLinkMapper.selectById(candidate.getId());
        assertThat(finalCandidate.getStatus()).isEqualTo("CONFIRMED");
        assertThat(finalCandidate.getRiskLevel()).isEqualTo("GENERAL");
        assertThat(finalCandidate.getSuggestedGeneration()).isEqualTo(2);
        assertThat(finalCandidate.getVersionNo()).isEqualTo(4);

        List<ReviewRecord> records = reviewRecords(candidate.getId());
        assertThat(records).hasSize(2);
        assertThat(records.get(1).getStage()).isEqualTo("EXPERT");
        assertThat(records.get(1).getAction()).isEqualTo("APPROVE");
        assertThat(records.get(1).getResult()).isEqualTo("SUCCESS");
        assertThat(records.get(1).getAfterJson()).contains("CONFIRMED", "confirmedLinkNo");
        assertThat(auditLogMapper.selectCount(
                Wrappers.<AuditLog>lambdaQuery()
                        .eq(AuditLog::getModule, "REVIEW")
                        .eq(AuditLog::getAction, "WRITE_CONFIRMED_LINK")
                        .eq(AuditLog::getObjectType, "CONFIRMED_LINK")
                        .eq(AuditLog::getObjectId, confirmed.getLinkNo())
                        .eq(AuditLog::getResult, "SUCCESS")
        )).isEqualTo(1L);

        // 已确认的候选不能重复确认；失败尝试不产生第二条正式链。
        expectBizError(expertToken,
                request(candidate.getCandidateNo(), "EXPERT", "APPROVE",
                        Map.of(), "重复确认", null),
                409, "REVIEW-4091");
        assertThat(confirmedLinkMapper.selectCount(
                Wrappers.<ConfirmedLink>lambdaQuery()
                        .eq(ConfirmedLink::getSourceCandidateId, candidate.getId())
        )).isEqualTo(1L);
        assertThat(candidateLinkMapper.selectById(candidate.getId()).getStatus()).isEqualTo("CONFIRMED");
    }

    @Test
    void initialModifyUpdatesWhitelistedFieldsAndKeepsBeforeAfterSnapshot() throws Exception {
        Fixture fixture = fixture("330100", "HIGH");
        CandidateLink candidate = fixture.candidate();
        Venue venue = createVenue("V" + shortUid());
        String reviewerToken = token("reviewer", "Review@12345");

        Map<String, Object> fields = new LinkedHashMap<>();
        fields.put("risk_level", "GENERAL");
        fields.put("exposure_end", "2026-12-19T22:00:00+08:00");
        fields.put("venue_code", venue.getVenueCode());
        fields.put("evidence_refs", List.of("TRK-A", "TRK-B"));
        fields.put("model_reason", "初审核对后调整理由");

        JsonNode response = submitSuccess(reviewerToken,
                request(candidate.getCandidateNo(), "INITIAL", "MODIFY", fields, "结构化调整", null));
        assertThat(response.at("/data/status").asText()).isEqualTo("INITIAL_APPROVED");
        assertThat(response.at("/data/confirmedLinkNo").isNull()).isTrue();

        CandidateLink updated = candidateLinkMapper.selectById(candidate.getId());
        assertThat(updated.getRiskLevel()).isEqualTo("GENERAL");
        assertThat(updated.getExposureEnd()).isEqualTo(LocalDateTime.of(2026, 12, 19, 22, 0));
        assertThat(updated.getVenueId()).isEqualTo(venue.getId());
        assertThat(updated.getEvidenceJson()).contains("TRK-A", "TRK-B");
        assertThat(updated.getModelReason()).isEqualTo("初审核对后调整理由");
        assertThat(updated.getVersionNo()).isEqualTo(2);

        List<ReviewRecord> records = reviewRecords(candidate.getId());
        assertThat(records).hasSize(1);
        ReviewRecord record = records.get(0);
        assertThat(record.getAction()).isEqualTo("MODIFY");
        assertThat(record.getResult()).isEqualTo("SUCCESS");
        assertThat(objectMapper.readTree(record.getBeforeJson()).path("riskLevel").asText())
                .isEqualTo("HIGH");
        assertThat(objectMapper.readTree(record.getAfterJson()).path("riskLevel").asText())
                .isEqualTo("GENERAL");
    }

    @Test
    void forbiddenFieldOrInvalidValueFailsAndStillRecordsFailureAudit() throws Exception {
        Fixture fixture = fixture("330100", "GENERAL");
        CandidateLink candidate = fixture.candidate();
        String reviewerToken = token("reviewer", "Review@12345");

        Map<String, Object> attempts = new LinkedHashMap<>();
        attempts.put("status", "CONFIRMED");
        expectBizError(reviewerToken,
                request(candidate.getCandidateNo(), "INITIAL", "MODIFY", attempts, "尝试改状态", null),
                400, "REVIEW-4001");

        Map<String, Object> badEnum = new LinkedHashMap<>();
        badEnum.put("relation_type", "NOT_A_RELATION");
        expectBizError(reviewerToken,
                request(candidate.getCandidateNo(), "INITIAL", "MODIFY", badEnum, "尝试非法枚举", null),
                400, "REVIEW-4001");

        CandidateLink unchanged = candidateLinkMapper.selectById(candidate.getId());
        assertThat(unchanged.getStatus()).isEqualTo("PENDING_REVIEW");
        assertThat(unchanged.getVersionNo()).isEqualTo(1);

        List<ReviewRecord> records = reviewRecords(candidate.getId());
        assertThat(records).hasSize(2);
        assertThat(records).allMatch(record -> "FAIL".equals(record.getResult()));
        assertThat(records).allMatch(record -> record.getAfterJson().contains("REVIEW-4001"));
        List<AuditLog> failures = auditLogMapper.selectList(
                Wrappers.<AuditLog>lambdaQuery()
                        .eq(AuditLog::getModule, "REVIEW")
                        .eq(AuditLog::getObjectType, "CANDIDATE_LINK")
                        .eq(AuditLog::getObjectId, String.valueOf(candidate.getId()))
                        .eq(AuditLog::getResult, "FAIL")
        );
        assertThat(failures).hasSize(2);

        // 驳回/退回补充必须填写原因；没有原因也不能改变状态。
        expectBizError(reviewerToken,
                request(candidate.getCandidateNo(), "INITIAL", "REJECT", null, null, null),
                400, "REVIEW-4001");
        assertThat(candidateLinkMapper.selectById(candidate.getId()).getStatus()).isEqualTo("PENDING_REVIEW");
    }

    @Test
    void permissionsAndDataScopeComeFromServerNotRequest() throws Exception {
        Fixture fixture = fixture("330100", "GENERAL");
        CandidateLink candidate = fixture.candidate();
        String dataAdminToken = token("data_admin", "Data@12345");

        Map<String, Object> forged = request(
                candidate.getCandidateNo(), "INITIAL", "CONFIRM", null, "无权限请求", null
        );
        forged.put("roleCode", "专家/科室负责人");
        forged.put("permissions", List.of("link:initial_review", "link:final_approve"));
        forged.put("userId", 4);
        expectBizError(dataAdminToken, forged, 403, "AUTH-4031");
        assertThat(candidateLinkMapper.selectById(candidate.getId()).getStatus()).isEqualTo("PENDING_REVIEW");

        String reviewerToken = token("reviewer", "Review@12345");
        submitSuccess(reviewerToken,
                request(candidate.getCandidateNo(), "INITIAL", "CONFIRM", null, "初审通过", null));
        // 研判复核人员没有 link:final_approve，不能做终审。
        expectBizError(reviewerToken,
                request(candidate.getCandidateNo(), "EXPERT", "APPROVE", null, "越权终审", null),
                403, "AUTH-4031");
        assertThat(candidateLinkMapper.selectById(candidate.getId()).getStatus())
                .isEqualTo("INITIAL_APPROVED");

        Fixture outsideRegion = fixture("320100", "GENERAL");
        expectBizError(reviewerToken,
                request(outsideRegion.candidate().getCandidateNo(), "INITIAL", "CONFIRM", null, "跨辖区", null),
                403, "AUTH-4031");
        assertThat(candidateLinkMapper.selectById(outsideRegion.candidate().getId()).getStatus())
                .isEqualTo("PENDING_REVIEW");

        mockMvc.perform(post("/api/review/submit")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "candidateNo", candidate.getCandidateNo(),
                                "stage", "INITIAL",
                                "action", "CONFIRM"
                        ))))
                .andExpect(status().isUnauthorized())
                .andExpect(header().string("X-Biz-Code", "AUTH-4012"));
    }

    @Test
    void highRiskNeedsDifferentInitialAndExpertReviewers() throws Exception {
        Fixture fixture = fixture("330100", "HIGH");
        CandidateLink candidate = fixture.candidate();
        ReviewUser both = createReviewUserWithBothPermissions();
        String bothToken = token(both.username(), "Review@12345");

        submitSuccess(bothToken,
                request(candidate.getCandidateNo(), "INITIAL", "CONFIRM", null, "初审通过", null));
        Map<String, Object> approveFields = new LinkedHashMap<>();
        approveFields.put("final_risk_level", "HIGH");
        expectBizError(bothToken,
                request(candidate.getCandidateNo(), "EXPERT", "APPROVE",
                        approveFields, "同一人终审", null),
                409, "REVIEW-4091");
        CandidateLink stillInitial = candidateLinkMapper.selectById(candidate.getId());
        assertThat(stillInitial.getStatus()).isEqualTo("INITIAL_APPROVED");
        assertThat(confirmedLinkMapper.selectCount(
                Wrappers.<ConfirmedLink>lambdaQuery()
                        .eq(ConfirmedLink::getSourceCandidateId, candidate.getId())
        )).isZero();

        String expertToken = token("expert", "Expert@12345");
        JsonNode approved = submitSuccess(expertToken,
                request(candidate.getCandidateNo(), "EXPERT", "APPROVE",
                        approveFields, "不同人员终审", null));
        ConfirmedLink confirmed = confirmedLinkMapper.selectById(
                approved.at("/data/confirmedLinkNo").asLong());
        assertThat(confirmed.getConfirmedBy()).isEqualTo(both.id());
        assertThat(confirmed.getExpertApprovedBy()).isEqualTo(4L);
    }

    @Test
    void needMoreInfoMergeReturnAndRejectFollowStateMachine() throws Exception {
        String reviewerToken = token("reviewer", "Review@12345");
        String expertToken = token("expert", "Expert@12345");

        Fixture returnFixture = fixture("330100", "GENERAL");
        CandidateLink returning = returnFixture.candidate();
        submitSuccess(reviewerToken,
                request(returning.getCandidateNo(), "INITIAL", "CONFIRM", null, "初审通过", null));
        JsonNode returned = submitSuccess(expertToken,
                request(returning.getCandidateNo(), "EXPERT", "RETURN", null, "补充轨迹后再审", null));
        assertThat(returned.at("/data/status").asText()).isEqualTo("PENDING_REVIEW");
        submitSuccess(reviewerToken,
                request(returning.getCandidateNo(), "INITIAL", "CONFIRM", null, "补充后初审通过", null));
        JsonNode rejected = submitSuccess(expertToken,
                request(returning.getCandidateNo(), "EXPERT", "REJECT", null, "终审驳回", null));
        assertThat(rejected.at("/data/status").asText()).isEqualTo("REJECTED");

        Fixture infoFixture = fixture("330100", "GENERAL");
        CandidateLink info = infoFixture.candidate();
        JsonNode more = submitSuccess(reviewerToken,
                request(info.getCandidateNo(), "INITIAL", "NEED_MORE_INFO", null, "需要补充证据", null));
        assertThat(more.at("/data/status").asText()).isEqualTo("NEED_MORE_INFO");
        JsonNode confirmedAfterInfo = submitSuccess(reviewerToken,
                request(info.getCandidateNo(), "INITIAL", "CONFIRM", null, "补充后确认", null));
        assertThat(confirmedAfterInfo.at("/data/status").asText()).isEqualTo("INITIAL_APPROVED");

        Fixture mergeFixture = fixture("330100", "GENERAL");
        Fixture mergeTargetFixture = fixture("330100", "GENERAL");
        Map<String, Object> mergeFields = Map.of(
                "merge_target_candidate_no", mergeTargetFixture.candidate().getCandidateNo()
        );
        JsonNode merged = submitSuccess(reviewerToken,
                request(mergeFixture.candidate().getCandidateNo(), "INITIAL", "MERGE",
                        mergeFields, "与另一候选重复，合并", null));
        assertThat(merged.at("/data/status").asText()).isEqualTo("MERGED");
        ReviewRecord mergeRecord = reviewRecords(mergeFixture.candidate().getId()).get(0);
        assertThat(mergeRecord.getAfterJson()).contains(mergeTargetFixture.candidate().getCandidateNo());
    }

    @Test
    void expertApprovalValidatesFinalFieldsAndExposureEventReference() throws Exception {
        Fixture fixture = fixture("330100", "GENERAL");
        CandidateLink candidate = fixture.candidate();
        String reviewerToken = token("reviewer", "Review@12345");
        String expertToken = token("expert", "Expert@12345");
        submitSuccess(reviewerToken,
                request(candidate.getCandidateNo(), "INITIAL", "CONFIRM", null, "初审通过", null));

        Map<String, Object> invalidRisk = new LinkedHashMap<>();
        invalidRisk.put("final_risk_level", "UNKNOWN");
        expectBizError(expertToken,
                request(candidate.getCandidateNo(), "EXPERT", "APPROVE", invalidRisk, null, null),
                400, "REVIEW-4001");

        Map<String, Object> commonWithoutEvent = new LinkedHashMap<>();
        commonWithoutEvent.put("relation_type", "COMMON_EXPOSURE");
        commonWithoutEvent.put("generation", 2);
        commonWithoutEvent.put("final_risk_level", "GENERAL");
        expectBizError(expertToken,
                request(candidate.getCandidateNo(), "EXPERT", "APPROVE", commonWithoutEvent, null, null),
                400, "REVIEW-4001");

        Venue venue = createVenue("V" + shortUid());
        ExposureEvent event = createExposureEvent("EV-" + shortUid(), venue.getId());
        Map<String, Object> validCommonExposure = new LinkedHashMap<>(commonWithoutEvent);
        validCommonExposure.put("venue_code", venue.getVenueCode());
        validCommonExposure.put("exposure_event_no", event.getEventNo());
        validCommonExposure.put("contact_mode", "MEAL");
        validCommonExposure.put("duration_minutes", 45);
        validCommonExposure.put("evidence_summary", "同一场所同一时间段共同暴露");
        JsonNode approved = submitSuccess(expertToken,
                request(candidate.getCandidateNo(), "EXPERT", "APPROVE",
                        validCommonExposure, "共同暴露终审通过", null));

        ConfirmedLink confirmed = confirmedLinkMapper.selectById(
                approved.at("/data/confirmedLinkNo").asLong());
        assertThat(confirmed.getRelationType()).isEqualTo("COMMON_EXPOSURE");
        assertThat(confirmed.getGeneration()).isEqualTo(2);
        assertThat(confirmed.getExposureEventId()).isEqualTo(event.getId());
        assertThat(confirmed.getVenueId()).isEqualTo(venue.getId());
        assertThat(confirmed.getContactMode()).isEqualTo("MEAL");
        assertThat(confirmed.getDurationMinutes()).isEqualTo(45);
        assertThat(confirmed.getFinalRiskLevel()).isEqualTo("GENERAL");
    }

    @Test
    void missingCandidateMismatchedStageAndStaleVersionReturnDocumentedCodes() throws Exception {
        Fixture fixture = fixture("330100", "GENERAL");
        CandidateLink candidate = fixture.candidate();
        String reviewerToken = token("reviewer", "Review@12345");
        String expertToken = token("expert", "Expert@12345");

        expectBizError(reviewerToken,
                request("CAND-NOT-EXIST-" + shortUid(), "INITIAL", "CONFIRM", null, null, null),
                404, "REVIEW-4041");

        expectBizError(reviewerToken,
                request(candidate.getCandidateNo(), "BAD_STAGE", "CONFIRM", null, null, null),
                400, "REVIEW-4001");
        expectBizError(reviewerToken,
                request(candidate.getCandidateNo(), "INITIAL", "APPROVE", null, null, null),
                400, "REVIEW-4001");
        expectBizError(expertToken,
                request(candidate.getCandidateNo(), "EXPERT", "APPROVE", null, null, null),
                409, "REVIEW-4091");

        expectBizError(reviewerToken,
                request(candidate.getCandidateNo(), "INITIAL", "CONFIRM", null, "版本过旧", 99),
                409, "REVIEW-4091");
        assertThat(candidateLinkMapper.selectById(candidate.getId()).getStatus()).isEqualTo("PENDING_REVIEW");

        submitSuccess(reviewerToken,
                request(candidate.getCandidateNo(), "INITIAL", "CONFIRM", null, "版本正确", 1));
        CandidateLink updated = candidateLinkMapper.selectById(candidate.getId());
        assertThat(updated.getVersionNo()).isEqualTo(2);
        // 再提交旧版本 1，状态和版本都不应再被改动。
        expectBizError(reviewerToken,
                request(candidate.getCandidateNo(), "INITIAL", "CONFIRM", null, "旧版本重放", 1),
                409, "REVIEW-4091");
        assertThat(candidateLinkMapper.selectById(candidate.getId()).getVersionNo()).isEqualTo(2);
    }

    private ReviewUser createReviewUserWithBothPermissions() {
        String username = "revboth_" + shortUid();
        SysUser user = new SysUser();
        user.setUsername(username);
        user.setPasswordHash(passwordEncoder.encode("Review@12345"));
        user.setRealName("双权限复核测试");
        user.setOrgCode("CDC3301");
        user.setRegionCode("330100");
        user.setStatus("ACTIVE");
        sysUserMapper.insert(user);
        for (String permission : List.of("link:initial_review", "link:final_approve")) {
            UserPermission row = new UserPermission();
            row.setUserId(user.getId());
            row.setRoleCode("双权限复核测试");
            row.setPermissionCode(permission);
            row.setDataScope("330100");
            row.setGrantedBy(1L);
            row.setGrantedAt(LocalDateTime.now());
            row.setStatus("ACTIVE");
            userPermissionMapper.insert(row);
        }
        return new ReviewUser(user.getId(), username);
    }

    private List<ReviewRecord> reviewRecords(Long candidateId) {
        return reviewRecordMapper.selectList(
                Wrappers.<ReviewRecord>lambdaQuery()
                        .eq(ReviewRecord::getObjectType, "CANDIDATE_LINK")
                        .eq(ReviewRecord::getObjectId, candidateId)
                        .orderByAsc(ReviewRecord::getId)
        );
    }

    private Fixture fixture(String regionCode, String riskLevel) {
        String uid = shortUid();
        ImportBatch batch = createBatch(2L);
        Person person = createPerson("RP" + uid, regionCode);
        CaseReport source = createCase("RC" + uid + "S", person.getId(), regionCode, batch.getId());
        CaseReport target = createCase("RC" + uid + "T", person.getId(), regionCode, batch.getId());
        CandidateLink candidate = createCandidate("CAND-" + uid, source.getId(), target.getId(),
                "PENDING_REVIEW", riskLevel, 1);
        return new Fixture(candidate, source, target);
    }

    private ImportBatch createBatch(long uploadedBy) {
        ImportBatch batch = new ImportBatch();
        batch.setBatchNo("RB-" + UUID.randomUUID());
        batch.setSourceOrg("复核测试来源");
        batch.setDiseaseCode("COVID19");
        batch.setDataDate(LocalDate.of(2026, 12, 20));
        batch.setFileCount(1);
        batch.setTotalRows(0);
        batch.setSuccessRows(0);
        batch.setErrorRows(0);
        batch.setStatus("PARSED");
        batch.setUploadedBy(uploadedBy);
        importBatchMapper.insert(batch);
        return batch;
    }

    private Person createPerson(String personCode, String regionCode) {
        Person person = new Person();
        person.setPersonCode(personCode);
        person.setName("复核测试人员");
        person.setSex("M");
        person.setAge(35);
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

    private CandidateLink createCandidate(
            String candidateNo, long sourceCaseId, long targetCaseId,
            String status, String riskLevel, int versionNo
    ) {
        CandidateLink link = new CandidateLink();
        link.setTaskId(1L);
        link.setCandidateNo(candidateNo);
        link.setSourceCaseId(sourceCaseId);
        link.setTargetCaseId(targetCaseId);
        link.setRelationType("PERSON_TO_PERSON");
        link.setRiskLevel(riskLevel);
        link.setRiskScore(new BigDecimal("82.00"));
        link.setSuggestedGeneration(1);
        link.setExposureStart(LocalDateTime.of(2026, 12, 19, 18, 0));
        link.setExposureEnd(LocalDateTime.of(2026, 12, 19, 20, 0));
        link.setEvidenceJson("[]");
        link.setRuleHitsJson("[]");
        link.setCounterEvidenceJson("[]");
        link.setModelReason("复核测试候选链");
        link.setModelConfidence(new BigDecimal("80.00"));
        link.setStatus(status);
        link.setVersionNo(versionNo);
        candidateLinkMapper.insert(link);
        return link;
    }

    private Venue createVenue(String venueCode) {
        Venue venue = new Venue();
        venue.setVenueCode(venueCode);
        venue.setVenueName("复核测试场所");
        venue.setVenueType("RESTAURANT");
        venueMapper.insert(venue);
        return venue;
    }

    private ExposureEvent createExposureEvent(String eventNo, long venueId) {
        ExposureEvent event = new ExposureEvent();
        event.setEventNo(eventNo);
        event.setVenueId(venueId);
        event.setStartAt(LocalDateTime.of(2026, 12, 19, 18, 0));
        event.setEndAt(LocalDateTime.of(2026, 12, 19, 20, 0));
        event.setDescription("复核测试共同暴露");
        exposureEventMapper.insert(event);
        return event;
    }

    private Map<String, Object> request(
            String candidateNo, String stage, String action,
            Map<String, Object> modifiedFields, String comment, Integer versionNo
    ) {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("candidateNo", candidateNo);
        body.put("stage", stage);
        body.put("action", action);
        body.put("modifiedFields", modifiedFields);
        body.put("comment", comment);
        if (versionNo != null) {
            body.put("versionNo", versionNo);
        }
        return body;
    }

    private JsonNode submitSuccess(String token, Map<String, Object> body) throws Exception {
        MvcResult result = submit(token, body)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.code").value(200))
                .andReturn();
        return objectMapper.readTree(result.getResponse().getContentAsString(StandardCharsets.UTF_8));
    }

    private void expectBizError(
            String token, Map<String, Object> body, int httpStatus, String businessCode
    ) throws Exception {
        submit(token, body)
                .andExpect(status().is(httpStatus))
                .andExpect(header().string("X-Biz-Code", businessCode));
    }

    private ResultActions submit(String token, Map<String, Object> body) throws Exception {
        return mockMvc.perform(post("/api/review/submit")
                .header("Authorization", "Bearer " + token)
                .contentType(MediaType.APPLICATION_JSON)
                .content(objectMapper.writeValueAsString(body)));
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
        return UUID.randomUUID().toString().replace("-", "").substring(0, 12);
    }

    private record Fixture(CandidateLink candidate, CaseReport source, CaseReport target) {
    }

    private record ReviewUser(Long id, String username) {
    }
}
