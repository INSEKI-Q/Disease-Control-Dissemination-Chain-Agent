package com.zhanghanwen.epidemicchain;

import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.zhanghanwen.epidemicchain.auth.entity.AuditLog;
import com.zhanghanwen.epidemicchain.auth.mapper.AuditLogMapper;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import java.nio.charset.StandardCharsets;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class WorkbenchAuditOverviewIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private AuditLogMapper auditLogMapper;

    @Test
    void userOverviewReturnsAllAccountsAndPermissionsWithoutPasswordMaterial() throws Exception {
        String adminToken = token("admin", "Admin@12345");
        MvcResult result = mockMvc.perform(get("/api/admin/users/overview")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.code").value(200))
                .andReturn();
        JsonNode data = json(result).path("data");
        assertThat(data.path("users").size()).isGreaterThanOrEqualTo(7);
        assertThat(data.path("roles").size()).isEqualTo(5);
        JsonNode admin = null;
        for (JsonNode user : data.path("users")) {
            if ("admin".equals(user.path("username").asText())) {
                admin = user;
                break;
            }
        }
        assertThat(admin).isNotNull();
        assertThat(admin.path("permissions").toString()).contains("user:manage", "audit:read");
        String body = result.getResponse().getContentAsString(StandardCharsets.UTF_8);
        assertThat(body).doesNotContain("passwordHash", "password_hash", "$2a$");

        String reviewerToken = token("reviewer", "Review@12345");
        mockMvc.perform(get("/api/admin/users/overview")
                        .header("Authorization", "Bearer " + reviewerToken))
                .andExpect(status().isForbidden());
    }

    @Test
    void dataAdminCanQueryAuditLogsAndReviewerCannot() throws Exception {
        String dataAdminToken = token("data_admin", "Data@12345");
        mockMvc.perform(post("/api/audit/logs/query")
                        .header("Authorization", "Bearer " + dataAdminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"page\":1,\"size\":1}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.code").value(200))
                .andExpect(jsonPath("$.data.total").isNumber());

        String reviewerToken = token("reviewer", "Review@12345");
        mockMvc.perform(post("/api/audit/logs/query")
                        .header("Authorization", "Bearer " + reviewerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"page\":1,\"size\":1}"))
                .andExpect(status().isForbidden());
    }

    @Test
    void workbenchTaskAndFileChangesWriteAuditWithDetails() throws Exception {
        String adminToken = token("admin", "Admin@12345");
        String dataAdminToken = token("data_admin", "Data@12345");
        String taskId = "AUDIT-WB-" + UUID.randomUUID().toString().replace("-", "").substring(0, 10);

        Map<String, Object> task = new LinkedHashMap<>();
        task.put("id", taskId);
        task.put("title", "审计覆盖测试任务");
        task.put("diseaseName", "流行性感冒");
        task.put("status", "PENDING_REVIEW");
        task.put("assignedTo", "reviewer");
        task.put("versionNo", 1);
        task.put("pushChain", List.of(Map.of("stage", "上传", "name", "数据管理员", "time", "刚刚")));
        saveTask(adminToken, task);

        task.put("status", "INITIAL_APPROVED");
        saveTask(adminToken, task);

        task.put("versionNo", 2);
        task.put("status", "CONFIRMED");
        saveTask(adminToken, task);

        task.put("versionNo", 3);
        task.put("dispositionCompletedAt", "12-30 11:40");
        task.put("dispositionCompletedBy", "系统管理员");
        saveTask(adminToken, task);

        task.put("versionNo", 4);
        task.put("warningSignals", Map.of("demo-signal", Map.of("preliminaryJudgment", "疑似")));
        saveTask(adminToken, task);

        MockMultipartFile file = new MockMultipartFile(
                "file", "audit-test.txt", "text/plain", "audit file body".getBytes(StandardCharsets.UTF_8)
        );
        MvcResult upload = mockMvc.perform(multipart("/api/workbench/tasks/{taskId}/files", taskId)
                        .file(file)
                        .header("Authorization", "Bearer " + dataAdminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.name").value("audit-test.txt"))
                .andReturn();
        String fileId = json(upload).path("data").path("id").asText();

        mockMvc.perform(delete("/api/workbench/tasks/{taskId}/files/{fileId}", taskId, fileId)
                        .header("Authorization", "Bearer " + dataAdminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.deleted").value(true));

        List<AuditLog> logs = auditLogMapper.selectList(
                Wrappers.<AuditLog>lambdaQuery()
                        .eq(AuditLog::getModule, "TASK")
                        .eq(AuditLog::getObjectId, taskId)
                        .orderByAsc(AuditLog::getId)
        );
        assertThat(logs).extracting(AuditLog::getAction)
                .containsExactly(
                        "TASK_CREATE",
                        "TASK_PUSH_FINAL_REVIEW",
                        "TASK_FINAL_APPROVED",
                        "TASK_DISPOSITION_COMPLETED",
                        "TASK_UPDATE_WARNING_SIGNAL",
                        "TASK_ADD_FILE",
                        "TASK_DELETE_FILE"
                );
        AuditLog update = logs.get(1);
        JsonNode updateBefore = objectMapper.readTree(update.getBeforeJson());
        JsonNode updateAfter = objectMapper.readTree(update.getAfterJson());
        assertThat(updateBefore.path("status").asText()).isEqualTo("PENDING_REVIEW");
        assertThat(updateBefore.path("changedFields").isArray()).isTrue();
        assertThat(updateAfter.path("status").asText()).isEqualTo("INITIAL_APPROVED");
        assertThat(updateAfter.path("request").asText()).isEqualTo("POST /api/workbench/tasks");
        AuditLog dispositionLog = logs.get(3);
        JsonNode dispositionAfter = objectMapper.readTree(dispositionLog.getAfterJson());
        assertThat(dispositionAfter.path("dispositionCompletedAt").asText()).isEqualTo("12-30 11:40");
        assertThat(dispositionAfter.path("changedFields").toString()).contains("dispositionCompletedAt");
        AuditLog warningLog = logs.get(4);
        JsonNode warningAfter = objectMapper.readTree(warningLog.getAfterJson());
        assertThat(warningAfter.path("changedFields").toString()).contains("warningSignals");
        assertThat(warningAfter.path("warningSignals").path("demo-signal").path("preliminaryJudgment").asText())
                .isEqualTo("疑似");
        AuditLog uploadLog = logs.get(5);
        assertThat(uploadLog.getBeforeJson()).isNull();
        JsonNode uploadAfter = objectMapper.readTree(uploadLog.getAfterJson());
        assertThat(uploadAfter.path("fileName").asText()).isEqualTo("audit-test.txt");
        assertThat(uploadAfter.path("sizeBytes").asLong()).isPositive();
        AuditLog deleteLog = logs.get(6);
        assertThat(objectMapper.readTree(deleteLog.getBeforeJson()).path("fileName").asText())
                .isEqualTo("audit-test.txt");
        assertThat(objectMapper.readTree(deleteLog.getAfterJson()).path("deleted").asBoolean()).isTrue();
    }

    @Test
    void taskDatasetReadsOnlyUploadedTaskContentAndEnforcesAccess() throws Exception {
        String adminToken = token("admin", "Admin@12345");
        String taskId = "DATASET-WB-" + UUID.randomUUID().toString().replace("-", "").substring(0, 10);
        Map<String, Object> task = new LinkedHashMap<>();
        task.put("id", taskId);
        task.put("title", "任务文件预览权限测试");
        task.put("diseaseName", "流行性感冒");
        task.put("status", "PENDING_REVIEW");
        task.put("assignedTo", "data_admin");
        task.put("versionNo", 1);
        saveTask(adminToken, task);

        String csv = "person_code,sex,age,occupation,region_code\n"
                + "P20269901,M,9,学生,330102\n"
                + "P20269902,F,10,学生,330102\n";
        MockMultipartFile file = new MockMultipartFile(
                "file", "人员信息.csv", "text/csv", csv.getBytes(StandardCharsets.UTF_8)
        );
        MvcResult upload = mockMvc.perform(multipart("/api/workbench/tasks/{taskId}/files", taskId)
                        .file(file)
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.id").value(org.hamcrest.Matchers.startsWith("WF-")))
                .andReturn();
        assertThat(json(upload).path("data").path("id").asText()).startsWith("WF-");

        mockMvc.perform(get("/api/workbench/tasks/{taskId}/dataset", taskId)
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.code").value(200))
                .andExpect(jsonPath("$.data.taskId").value(taskId))
                .andExpect(jsonPath("$.data.files.length()").value(1))
                .andExpect(jsonPath("$.data.files[0].name").value("人员信息.csv"))
                .andExpect(jsonPath("$.data.files[0].preview.type").value("table"))
                .andExpect(jsonPath("$.data.files[0].datasets[0].dataType").value("person"))
                .andExpect(jsonPath("$.data.files[0].datasets[0].rows.length()").value(2))
                .andExpect(jsonPath("$.data.warnings.length()").value(0));

        String reviewerToken = token("reviewer", "Review@12345");
        mockMvc.perform(get("/api/workbench/tasks/{taskId}/dataset", taskId)
                        .header("Authorization", "Bearer " + reviewerToken))
                .andExpect(status().isForbidden());
    }

    private void saveTask(String token, Map<String, Object> task) throws Exception {
        mockMvc.perform(post("/api/workbench/tasks")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(task)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.code").value(200));
    }

    private String token(String username, String password) throws Exception {
        MvcResult result = mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "username", username,
                                "password", password
                        ))))
                .andExpect(status().isOk())
                .andReturn();
        return json(result).path("data").path("token").asText();
    }

    private JsonNode json(MvcResult result) throws Exception {
        return objectMapper.readTree(result.getResponse().getContentAsString(StandardCharsets.UTF_8));
    }
}
