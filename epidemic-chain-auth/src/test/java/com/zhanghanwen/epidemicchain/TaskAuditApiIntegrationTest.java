package com.zhanghanwen.epidemicchain;

import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.zhanghanwen.epidemicchain.audit.entity.AuditEvent;
import com.zhanghanwen.epidemicchain.audit.mapper.AuditEventMapper;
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
import com.zhanghanwen.epidemicchain.query.entity.Person;
import com.zhanghanwen.epidemicchain.query.mapper.CandidateLinkMapper;
import com.zhanghanwen.epidemicchain.query.mapper.CaseReportMapper;
import com.zhanghanwen.epidemicchain.query.mapper.PersonMapper;
import com.zhanghanwen.epidemicchain.task.entity.SuspicionItem;
import com.zhanghanwen.epidemicchain.task.entity.TaskNotification;
import com.zhanghanwen.epidemicchain.task.entity.VerificationTask;
import com.zhanghanwen.epidemicchain.task.mapper.SuspicionItemMapper;
import com.zhanghanwen.epidemicchain.task.mapper.TaskNotificationMapper;
import com.zhanghanwen.epidemicchain.task.mapper.VerificationTaskMapper;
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
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class TaskAuditApiIntegrationTest {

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
    private SuspicionItemMapper suspicionItemMapper;
    @Autowired
    private VerificationTaskMapper verificationTaskMapper;
    @Autowired
    private TaskNotificationMapper taskNotificationMapper;
    @Autowired
    private AuditLogMapper auditLogMapper;
    @Autowired
    private AuditEventMapper auditEventMapper;
    @Autowired
    private SysUserMapper sysUserMapper;
    @Autowired
    private UserPermissionMapper userPermissionMapper;
    @Autowired
    private PasswordEncoder passwordEncoder;

    @Test
    void dispatchCreatesTaskNotificationAuditAndRejectsDuplicate() throws Exception {
        TaskFixture fixture = taskFixture("330100", "HIGH");
        PlainUser assignee = createPlainUser();
        String assigneeToken = token(assignee.username(), "Task@12345");
        String reviewerToken = token("reviewer", "Review@12345");
        Map<String, Object> body = dispatchBody(
                fixture.suspicion().getSuspicionNo(),
                "请核实轨迹TRK-CURL与接触记录是否一致",
                assignee.id(),
                "2099-01-01T12:00:00"
        );

        JsonNode response = dispatchSuccess(reviewerToken, body);
        String taskNo = response.at("/data/taskNo").asText();
        assertThat(taskNo).startsWith("VT-");
        assertThat(response.at("/data/status").asText()).isEqualTo("PENDING");

        VerificationTask task = verificationTaskMapper.selectOne(
                Wrappers.<VerificationTask>lambdaQuery().eq(VerificationTask::getTaskNo, taskNo)
        );
        assertThat(task).isNotNull();
        assertThat(task.getSuspicionId()).isEqualTo(fixture.suspicion().getId());
        assertThat(task.getAssigneeId()).isEqualTo(assignee.id());
        assertThat(task.getCreatedBy()).isEqualTo(3L);
        assertThat(task.getPriority()).isEqualTo("HIGH");
        assertThat(task.getStatus()).isEqualTo("PENDING");
        assertThat(task.getDueDate()).isEqualTo(LocalDateTime.of(2099, 1, 1, 12, 0));
        assertThat(suspicionItemMapper.selectById(fixture.suspicion().getId()).getStatus())
                .isEqualTo("VERIFICATION_PENDING");

        List<TaskNotification> notifications = taskNotificationMapper.selectList(
                Wrappers.<TaskNotification>lambdaQuery().eq(TaskNotification::getTaskId, task.getId())
        );
        assertThat(notifications).hasSize(1);
        assertThat(notifications.get(0).getUserId()).isEqualTo(assignee.id());
        assertThat(notifications.get(0).getNotificationType()).isEqualTo("TASK_ASSIGNED");
        assertThat(notifications.get(0).getIsRead()).isFalse();
        assertThat(notifications.get(0).getTitle()).contains(taskNo);
        assertThat(auditLogMapper.selectCount(
                Wrappers.<AuditLog>lambdaQuery()
                        .eq(AuditLog::getModule, "TASK")
                        .eq(AuditLog::getAction, "DISPATCH_VERIFICATION_TASK")
                        .eq(AuditLog::getObjectType, "VERIFICATION_TASK")
                        .eq(AuditLog::getObjectId, taskNo)
                        .eq(AuditLog::getUserId, 3L)
                        .eq(AuditLog::getResult, "SUCCESS")
        )).isEqualTo(1L);

        JsonNode list = notifications(assigneeToken, 1, 20);
        assertThat(list.at("/data/total").asLong()).isEqualTo(1L);
        JsonNode item = list.at("/data/items/0");
        assertThat(item.path("id").asLong()).isEqualTo(notifications.get(0).getId());
        assertThat(item.path("title").asText()).contains(taskNo);
        assertThat(item.path("content").asText()).contains("请核实轨迹TRK-CURL");
        assertThat(item.path("read").asBoolean()).isFalse();
        assertThat(item.path("createdAt").asText()).isNotBlank();

        dispatchExpecting(reviewerToken, body, status().isConflict(), "TASK-4091");
        assertThat(verificationTaskMapper.selectCount(
                Wrappers.<VerificationTask>lambdaQuery()
                        .eq(VerificationTask::getSuspicionId, fixture.suspicion().getId())
        )).isEqualTo(1L);
        assertThat(taskNotificationMapper.selectCount(
                Wrappers.<TaskNotification>lambdaQuery().eq(TaskNotification::getTaskId, task.getId())
        )).isEqualTo(1L);
    }

    @Test
    void notificationListRefreshesOverdueTasksIdempotentlyAndPagesResults() throws Exception {
        TaskFixture fixture = taskFixture("330100", "LOW");
        PlainUser assignee = createPlainUser();
        String assigneeToken = token(assignee.username(), "Task@12345");
        String reviewerToken = token("reviewer", "Review@12345");
        JsonNode dispatched = dispatchSuccess(reviewerToken, dispatchBody(
                fixture.suspicion().getSuspicionNo(), "超时提醒测试", assignee.id(),
                "2099-01-01T12:00:00"
        ));
        String taskNo = dispatched.at("/data/taskNo").asText();
        VerificationTask task = verificationTaskMapper.selectOne(
                Wrappers.<VerificationTask>lambdaQuery().eq(VerificationTask::getTaskNo, taskNo)
        );
        VerificationTask overdueUpdate = new VerificationTask();
        overdueUpdate.setId(task.getId());
        overdueUpdate.setDueDate(LocalDateTime.now().minusHours(1));
        verificationTaskMapper.updateById(overdueUpdate);

        JsonNode firstList = notifications(assigneeToken, 1, 20);
        assertThat(firstList.at("/data/total").asLong()).isEqualTo(2L);
        assertThat(firstList.at("/data/items").findValuesAsText("title"))
                .anyMatch(title -> title.contains("核查任务已超期：" + taskNo));
        assertThat(firstList.at("/data/items").findValuesAsText("read"))
                .isNotEmpty();
        assertThat(verificationTaskMapper.selectById(task.getId()).getStatus()).isEqualTo("OVERDUE");
        assertThat(taskNotificationMapper.selectCount(
                Wrappers.<TaskNotification>lambdaQuery()
                        .eq(TaskNotification::getTaskId, task.getId())
                        .eq(TaskNotification::getNotificationType, "TASK_OVERDUE")
        )).isEqualTo(1L);

        JsonNode secondList = notifications(assigneeToken, 1, 20);
        assertThat(secondList.at("/data/total").asLong()).isEqualTo(2L);
        JsonNode page2 = notifications(assigneeToken, 2, 1);
        assertThat(page2.at("/data/total").asLong()).isEqualTo(2L);
        assertThat(page2.at("/data/items").size()).isEqualTo(1);
        assertThat(page2.at("/data/items/0/title").asText()).contains("核查任务待办：" + taskNo);

        mockMvc.perform(get("/api/notifications")
                        .header("Authorization", "Bearer " + assigneeToken)
                        .param("page", "0")
                        .param("size", "20"))
                .andExpect(status().isBadRequest())
                .andExpect(header().string("X-Biz-Code", "TASK-4001"));
        mockMvc.perform(get("/api/notifications"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void dispatchValidatesParamsPermissionAssigneeAndDataScope() throws Exception {
        TaskFixture fixture = taskFixture("330100", "GENERAL");
        TaskFixture outside = taskFixture("320100", "GENERAL");
        PlainUser unused = createPlainUser();
        String reviewerToken = token("reviewer", "Review@12345");
        String dataAdminToken = token("data_admin", "Data@12345");

        dispatchExpecting(reviewerToken, dispatchBody(
                fixture.suspicion().getSuspicionNo(), " ", unused.id(), "2099-01-01T12:00:00"
        ), status().isBadRequest(), "TASK-4001");
        dispatchExpecting(reviewerToken, dispatchBody(
                fixture.suspicion().getSuspicionNo(), "过去时间", unused.id(), "2020-01-01T12:00:00"
        ), status().isBadRequest(), "TASK-4001");
        dispatchExpecting(reviewerToken, dispatchBody(
                "NO-SUCH-SUSPICION-" + shortUid(), "不存在", unused.id(), "2099-01-01T12:00:00"
        ), status().isNotFound(), "TASK-4041");
        dispatchExpecting(reviewerToken, dispatchBody(
                fixture.suspicion().getSuspicionNo(), "不存在负责人", 999999L, "2099-01-01T12:00:00"
        ), status().isBadRequest(), "TASK-4001");
        dispatchExpecting(reviewerToken, dispatchBody(
                outside.suspicion().getSuspicionNo(), "跨辖区", unused.id(), "2099-01-01T12:00:00"
        ), status().isForbidden(), "AUTH-4031");
        dispatchExpecting(dataAdminToken, dispatchBody(
                fixture.suspicion().getSuspicionNo(), "无权限", unused.id(), "2099-01-01T12:00:00"
        ), status().isForbidden(), "AUTH-4031");
        mockMvc.perform(post("/api/tasks/dispatch")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(dispatchBody(
                                fixture.suspicion().getSuspicionNo(), "未登录", unused.id(),
                                "2099-01-01T12:00:00"
                        ))))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void appendAuditLogIsIdempotentAndQueryFiltersByModuleUserAndTime() throws Exception {
        SysUser auditor = sysUserMapper.selectOne(
                Wrappers.<SysUser>lambdaQuery().eq(SysUser::getUsername, "auditor")
        );
        String auditorToken = token("auditor", "Audit@12345");
        String uid = shortUid();
        String eventId = "AUD-EVT-" + uid;
        String module = "AUDTEST" + uid;
        Map<String, Object> append = new LinkedHashMap<>();
        append.put("eventId", eventId);
        append.put("eventType", "TEST_EVENT");
        append.put("module", module);
        append.put("action", "TEST_ACTION");
        append.put("objectType", "TEST_OBJECT");
        append.put("objectId", "OBJ-" + uid);
        append.put("beforeJson", Map.of("value", 1));
        append.put("afterJson", Map.of("value", 2));
        append.put("operatorId", auditor.getId());
        append.put("result", "SUCCESS");

        long auditId = appendSuccess(auditorToken, append).at("/data/auditId").asLong();
        long auditIdAgain = appendSuccess(auditorToken, append).at("/data/auditId").asLong();
        assertThat(auditIdAgain).isEqualTo(auditId);
        assertThat(auditEventMapper.selectById(eventId).getEventType()).isEqualTo("TEST_EVENT");
        assertThat(auditLogMapper.selectCount(
                Wrappers.<AuditLog>lambdaQuery()
                        .eq(AuditLog::getModule, module)
                        .eq(AuditLog::getObjectId, "OBJ-" + uid)
        )).isEqualTo(1L);

        Map<String, Object> query = new LinkedHashMap<>();
        query.put("userId", auditor.getId());
        query.put("module", module);
        query.put("startTime", LocalDateTime.now().minusMinutes(2).toString());
        query.put("endTime", LocalDateTime.now().plusMinutes(2).toString());
        query.put("page", 1);
        query.put("size", 20);
        JsonNode response = querySuccess(auditorToken, query);
        assertThat(response.at("/data/total").asLong()).isEqualTo(1L);
        JsonNode record = response.at("/data/records/0");
        assertThat(record.path("id").asLong()).isEqualTo(auditId);
        assertThat(record.path("userId").asLong()).isEqualTo(auditor.getId());
        assertThat(record.path("eventId").asText()).isEqualTo(eventId);
        assertThat(record.path("eventType").asText()).isEqualTo("TEST_EVENT");
        assertThat(record.path("module").asText()).isEqualTo(module);
        assertThat(record.path("beforeJson").path("value").asInt()).isEqualTo(1);
        assertThat(record.path("afterJson").path("value").asInt()).isEqualTo(2);
        assertThat(record.path("result").asText()).isEqualTo("SUCCESS");

        String reviewerToken = token("reviewer", "Review@12345");
        queryExpecting(reviewerToken, query, status().isForbidden(), "AUTH-4031");
        Map<String, Object> badPage = new LinkedHashMap<>(query);
        badPage.put("page", 0);
        queryExpecting(auditorToken, badPage, status().isBadRequest(), "AUDIT-4001");

        Map<String, Object> incomplete = new LinkedHashMap<>(append);
        incomplete.remove("eventType");
        incomplete.put("eventId", "AUD-EVT-BAD-" + uid);
        appendExpecting(auditorToken, incomplete, status().isBadRequest(), "AUDIT-4002");
        Map<String, Object> wrongOperator = new LinkedHashMap<>(append);
        wrongOperator.put("eventId", "AUD-EVT-WRONG-" + uid);
        wrongOperator.put("operatorId", 3L);
        appendExpecting(auditorToken, wrongOperator, status().isForbidden(), "AUTH-4031");
        mockMvc.perform(post("/api/audit/logs/query")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(query)))
                .andExpect(status().isUnauthorized());
    }

    private JsonNode appendSuccess(String token, Map<String, Object> body) throws Exception {
        MvcResult result = appendResult(token, body)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.code").value(200))
                .andReturn();
        return objectMapper.readTree(result.getResponse().getContentAsString(StandardCharsets.UTF_8));
    }

    private void appendExpecting(
            String token, Map<String, Object> body,
            org.springframework.test.web.servlet.ResultMatcher statusMatcher, String code
    ) throws Exception {
        appendResult(token, body)
                .andExpect(statusMatcher)
                .andExpect(header().string("X-Biz-Code", code));
    }

    private ResultActions appendResult(String token, Map<String, Object> body) throws Exception {
        return mockMvc.perform(post("/api/audit/logs")
                .header("Authorization", "Bearer " + token)
                .contentType(MediaType.APPLICATION_JSON)
                .content(objectMapper.writeValueAsString(body)));
    }

    private JsonNode querySuccess(String token, Map<String, Object> body) throws Exception {
        MvcResult result = queryResult(token, body)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.code").value(200))
                .andReturn();
        return objectMapper.readTree(result.getResponse().getContentAsString(StandardCharsets.UTF_8));
    }

    private void queryExpecting(
            String token, Map<String, Object> body,
            org.springframework.test.web.servlet.ResultMatcher statusMatcher, String code
    ) throws Exception {
        queryResult(token, body)
                .andExpect(statusMatcher)
                .andExpect(header().string("X-Biz-Code", code));
    }

    private ResultActions queryResult(String token, Map<String, Object> body) throws Exception {
        return mockMvc.perform(post("/api/audit/logs/query")
                .header("Authorization", "Bearer " + token)
                .contentType(MediaType.APPLICATION_JSON)
                .content(objectMapper.writeValueAsString(body)));
    }

    private JsonNode notifications(String token, int page, int size) throws Exception {
        MvcResult result = mockMvc.perform(get("/api/notifications")
                        .header("Authorization", "Bearer " + token)
                        .param("page", String.valueOf(page))
                        .param("size", String.valueOf(size)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.code").value(200))
                .andReturn();
        return objectMapper.readTree(result.getResponse().getContentAsString(StandardCharsets.UTF_8));
    }

    private JsonNode dispatchSuccess(String token, Map<String, Object> body) throws Exception {
        MvcResult result = dispatchResult(token, body)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.code").value(200))
                .andReturn();
        return objectMapper.readTree(result.getResponse().getContentAsString(StandardCharsets.UTF_8));
    }

    private void dispatchExpecting(
            String token, Map<String, Object> body,
            org.springframework.test.web.servlet.ResultMatcher statusMatcher, String code
    ) throws Exception {
        dispatchResult(token, body)
                .andExpect(statusMatcher)
                .andExpect(header().string("X-Biz-Code", code));
    }

    private ResultActions dispatchResult(String token, Map<String, Object> body) throws Exception {
        return mockMvc.perform(post("/api/tasks/dispatch")
                .header("Authorization", "Bearer " + token)
                .contentType(MediaType.APPLICATION_JSON)
                .content(objectMapper.writeValueAsString(body)));
    }

    private Map<String, Object> dispatchBody(
            String suspicionNo, String content, long assigneeId, String dueDate
    ) {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("suspicionNo", suspicionNo);
        body.put("content", content);
        body.put("assigneeId", assigneeId);
        body.put("dueDate", dueDate);
        return body;
    }

    private TaskFixture taskFixture(String regionCode, String severity) {
        String uid = shortUid();
        ImportBatch batch = new ImportBatch();
        batch.setBatchNo("TB-" + UUID.randomUUID());
        batch.setSourceOrg("任务通知测试");
        batch.setDiseaseCode("COVID19");
        batch.setDataDate(LocalDate.of(2026, 12, 20));
        batch.setFileCount(1);
        batch.setTotalRows(2);
        batch.setSuccessRows(2);
        batch.setErrorRows(0);
        batch.setStatus("PARSED");
        batch.setUploadedBy(2L);
        importBatchMapper.insert(batch);

        Person person = new Person();
        person.setPersonCode("TP" + uid);
        person.setName("任务通知测试人员");
        person.setRegionCode(regionCode);
        personMapper.insert(person);
        CaseReport source = caseReport("TC" + uid + "S", person.getId(), regionCode, batch.getId());
        CaseReport target = caseReport("TC" + uid + "T", person.getId(), regionCode, batch.getId());

        CandidateLink candidate = new CandidateLink();
        candidate.setTaskId(1L);
        candidate.setCandidateNo("TCAND" + uid);
        candidate.setSourceCaseId(source.getId());
        candidate.setTargetCaseId(target.getId());
        candidate.setRelationType("PERSON_TO_PERSON");
        candidate.setRiskLevel(severity);
        candidate.setRiskScore(new BigDecimal("80.00"));
        candidate.setSuggestedGeneration(1);
        candidate.setExposureStart(LocalDateTime.of(2026, 12, 20, 10, 0));
        candidate.setExposureEnd(LocalDateTime.of(2026, 12, 20, 12, 0));
        candidate.setEvidenceJson("[]");
        candidate.setRuleHitsJson("[]");
        candidate.setCounterEvidenceJson("[]");
        candidate.setModelReason("任务通知测试候选");
        candidate.setModelConfidence(new BigDecimal("80.00"));
        candidate.setStatus("PENDING_REVIEW");
        candidate.setVersionNo(1);
        candidateLinkMapper.insert(candidate);

        SuspicionItem suspicion = new SuspicionItem();
        suspicion.setSuspicionNo("TSUS" + uid);
        suspicion.setTaskId(1L);
        suspicion.setCandidateLinkId(candidate.getId());
        suspicion.setSuspicionType("EVIDENCE_GAP");
        suspicion.setSeverity(severity);
        suspicion.setStatus("OPEN");
        suspicion.setDescription("任务通知测试疑点");
        suspicionItemMapper.insert(suspicion);
        return new TaskFixture(candidate, suspicion);
    }

    private CaseReport caseReport(String caseNo, long personId, String regionCode, long batchId) {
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

    private PlainUser createPlainUser() throws Exception {
        String username = "taskuser_" + shortUid();
        SysUser user = new SysUser();
        user.setUsername(username);
        user.setPasswordHash(passwordEncoder.encode("Task@12345"));
        user.setRealName("任务通知测试用户");
        user.setOrgCode("CDC3301");
        user.setRegionCode("330100");
        user.setStatus("ACTIVE");
        sysUserMapper.insert(user);
        UserPermission permission = new UserPermission();
        permission.setUserId(user.getId());
        permission.setRoleCode("通知测试用户");
        permission.setPermissionCode("query:read");
        permission.setDataScope("330100");
        permission.setGrantedBy(1L);
        permission.setGrantedAt(LocalDateTime.now());
        permission.setStatus("ACTIVE");
        userPermissionMapper.insert(permission);
        return new PlainUser(user.getId(), username);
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

    private record TaskFixture(CandidateLink candidate, SuspicionItem suspicion) {
    }

    private record PlainUser(Long id, String username) {
    }
}
