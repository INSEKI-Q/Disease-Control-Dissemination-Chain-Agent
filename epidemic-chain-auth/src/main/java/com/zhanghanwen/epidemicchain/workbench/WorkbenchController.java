package com.zhanghanwen.epidemicchain.workbench;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.zhanghanwen.epidemicchain.audit.service.AuditLogService;
import com.zhanghanwen.epidemicchain.auth.security.LoginUser;
import com.zhanghanwen.epidemicchain.auth.security.SecurityUtils;
import com.zhanghanwen.epidemicchain.common.api.Result;
import com.zhanghanwen.epidemicchain.common.exception.AuthException;
import lombok.RequiredArgsConstructor;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;

/**
 * 任务工作区持久化接口（本轮为前端样例补齐的后端落库能力）。
 *
 * 任务整体存为 task_json，保持候选链、审核字段、推送链等结构原样，
 * 审核人修改后的字段因此能够刷新后继续存在。任务可见性仍然在服务端过滤：
 * 普通用户只读推送给自己的任务，系统管理员和数据管理员读全部。
 */
@RestController
@RequestMapping("/api/workbench")
@RequiredArgsConstructor
public class WorkbenchController {

    private static final Set<String> GLOBAL_VIEW_USERS = Set.of("admin", "data_admin");
    private static final Set<String> FILE_EDITOR_PERMISSIONS = Set.of(
            "data:import", "link:initial_review", "link:final_approve"
    );

    private final JdbcTemplate jdbcTemplate;
    private final ObjectMapper objectMapper;
    private final AuditLogService auditLogService;

    private static final Set<String> AUDIT_IGNORED_TASK_FIELDS = Set.of("versionNo", "files", "updated");

    @GetMapping("/tasks")
    public Result<List<Map<String, Object>>> listTasks() throws Exception {
        LoginUser user = SecurityUtils.currentUser();
        List<Map<String, Object>> rows = jdbcTemplate.queryForList(
                "SELECT task_json, DATE_FORMAT(updated_at, '%Y-%m-%dT%H:%i:%s') AS updated_at_text "
                        + "FROM workbench_task ORDER BY updated_at DESC"
        );
        List<Map<String, Object>> tasks = new ArrayList<>();
        for (Map<String, Object> row : rows) {
            Map<String, Object> task = objectMapper.readValue(
                    String.valueOf(row.get("task_json")), new TypeReference<Map<String, Object>>() {}
            );
            if (row.get("updated_at_text") != null) {
                task.put("updatedAt", String.valueOf(row.get("updated_at_text")));
            }
            tasks.add(task);
        }
        if (!GLOBAL_VIEW_USERS.contains(user.getUsername())) {
            tasks.removeIf(task -> !user.getUsername().equals(String.valueOf(task.get("assignedTo"))));
        }
        return Result.success(tasks);
    }

    @PostMapping("/tasks")
    @Transactional
    public Result<Map<String, Object>> saveTask(@RequestBody Map<String, Object> task) throws Exception {
        LoginUser user = SecurityUtils.currentUser();
        Object id = task.get("id");
        if (id == null || String.valueOf(id).isBlank()) {
            throw new AuthException("WORKBENCH-4000", "任务缺少 id");
        }
        String taskId = String.valueOf(id);
        Map<String, Object> beforeTask = null;
        List<String> existingRows = jdbcTemplate.queryForList(
                "SELECT task_json FROM workbench_task WHERE id = ? FOR UPDATE", String.class, taskId
        );
        if (!existingRows.isEmpty()) {
            Map<String, Object> existing = objectMapper.readValue(
                    existingRows.get(0), new TypeReference<Map<String, Object>>() {}
            );
            beforeTask = existing;
            boolean globalUser = GLOBAL_VIEW_USERS.contains(user.getUsername());
            if (!globalUser && !user.getUsername().equals(String.valueOf(existing.get("assignedTo")))) {
                throw new AuthException(AuthException.FORBIDDEN, "无权限修改未推送给自己的任务");
            }
            int existingVersion = versionOf(existing);
            int incomingVersion = versionOf(task);
            if (existingVersion != incomingVersion) {
                throw new AuthException("WORKBENCH-4090", "任务已被其他用户更新，请刷新后重试");
            }
            task.put("versionNo", existingVersion + 1);
        } else if (!task.containsKey("versionNo")) {
            task.put("versionNo", 1);
        }
        String json = objectMapper.writeValueAsString(task);
        jdbcTemplate.update(
                "INSERT INTO workbench_task (id, task_json, created_by) VALUES (?, ?, ?) "
                        + "ON DUPLICATE KEY UPDATE task_json = VALUES(task_json), updated_at = CURRENT_TIMESTAMP",
                taskId, json, user.getUsername()
        );
        if (beforeTask == null) {
            recordTaskCreated(user, taskId, task);
        } else {
            recordTaskChanged(user, taskId, beforeTask, task);
        }
        return Result.success(task);
    }

    @GetMapping("/notifications")
    public Result<List<Map<String, Object>>> listNotifications() {
        LoginUser user = SecurityUtils.currentUser();
        List<Map<String, Object>> list = jdbcTemplate.query(
                "SELECT id, title, content, time_label, read_flag FROM workbench_notification "
                        + "WHERE role_key = ? ORDER BY id DESC LIMIT 100",
                (rs, rowNumber) -> {
                    Map<String, Object> item = new LinkedHashMap<>();
                    item.put("id", rs.getLong("id"));
                    item.put("title", rs.getString("title"));
                    item.put("content", rs.getString("content"));
                    item.put("time", rs.getString("time_label"));
                    item.put("read", rs.getInt("read_flag") == 1);
                    return item;
                },
                user.getUsername()
        );
        return Result.success(list);
    }

    @PostMapping("/notifications")
    public Result<Map<String, Object>> createNotification(@RequestBody Map<String, Object> request) {
        SecurityUtils.currentUser();
        String role = String.valueOf(request.getOrDefault("role", "")).trim();
        String title = String.valueOf(request.getOrDefault("title", "")).trim();
        if (role.isEmpty() || title.isEmpty()) {
            throw new AuthException("WORKBENCH-4000", "通知缺少接收人或标题");
        }
        jdbcTemplate.update(
                "INSERT INTO workbench_notification (role_key, title, content, time_label, read_flag) VALUES (?, ?, ?, ?, ?)",
                role, title,
                String.valueOf(request.getOrDefault("content", "")),
                String.valueOf(request.getOrDefault("time", "")),
                Boolean.TRUE.equals(request.get("read")) ? 1 : 0
        );
        return Result.success(request);
    }

    @PostMapping(value = "/tasks/{taskId}/files", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @Transactional
    public Result<Map<String, Object>> uploadTaskFile(
            @PathVariable String taskId,
            @RequestParam("file") MultipartFile file
    ) throws Exception {
        LoginUser user = SecurityUtils.currentUser();
        if (!canEditTaskFiles(user)) {
            throw new AuthException(AuthException.FORBIDDEN, "只有数据管理员和初审/终审人员可以上传任务文件");
        }
        if (file == null || file.isEmpty()) {
            throw new IllegalArgumentException("文件为空");
        }
        String name = file.getOriginalFilename() == null ? "未命名文件" : file.getOriginalFilename();
        String lower = name.toLowerCase();
        String kind = lower.endsWith(".xlsx") ? "xlsx"
                : lower.endsWith(".csv") ? "csv"
                : lower.endsWith(".docx") ? "docx"
                : lower.endsWith(".pdf") ? "pdf"
                : lower.endsWith(".txt") ? "txt" : "txt";
        String id = "WF-" + UUID.randomUUID().toString().replace("-", "").substring(0, 16);
        jdbcTemplate.update(
                "INSERT INTO workbench_task_file (id, task_id, file_name, kind, label, content, size_bytes, uploaded_by) "
                        + "VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
                id, taskId, name, kind, "上传文件", file.getBytes(), file.getSize(), user.getUsername()
        );
        Map<String, Object> result = new LinkedHashMap<>();
        result.put("id", id);
        result.put("name", name);
        result.put("kind", kind);
        result.put("label", "上传文件");
        result.put("sizeBytes", file.getSize());
        result.put("customText", "");
        Map<String, Object> after = new LinkedHashMap<>();
        after.put("taskId", taskId);
        after.put("fileId", id);
        after.put("fileName", name);
        after.put("kind", kind);
        after.put("sizeBytes", file.getSize());
        after.put("uploadedBy", user.getUsername());
        auditLogService.appendInternal(
                user, "TASK_FILE_UPLOADED", "TASK", "TASK_ADD_FILE",
                "WORKBENCH_TASK", taskId, null, after, "SUCCESS"
        );
        return Result.success(result);
    }

    @DeleteMapping("/tasks/{taskId}/files/{fileId}")
    @Transactional
    public Result<Map<String, Object>> deleteTaskFile(
            @PathVariable String taskId,
            @PathVariable String fileId
    ) {
        LoginUser user = SecurityUtils.currentUser();
        if (!canEditTaskFiles(user)) {
            throw new AuthException(AuthException.FORBIDDEN, "只有数据管理员和初审/终审人员可以删除任务文件");
        }
        List<Map<String, Object>> existingFiles = jdbcTemplate.queryForList(
                "SELECT file_name, kind, size_bytes, uploaded_by FROM workbench_task_file WHERE id = ? AND task_id = ?",
                fileId, taskId
        );
        int deleted = jdbcTemplate.update(
                "DELETE FROM workbench_task_file WHERE id = ? AND task_id = ?", fileId, taskId
        );
        if (deleted > 0 && !existingFiles.isEmpty()) {
            Map<String, Object> metadata = existingFiles.get(0);
            Map<String, Object> before = new LinkedHashMap<>();
            before.put("taskId", taskId);
            before.put("fileId", fileId);
            before.put("fileName", metadata.get("file_name"));
            before.put("kind", metadata.get("kind"));
            before.put("sizeBytes", metadata.get("size_bytes"));
            before.put("uploadedBy", metadata.get("uploaded_by"));
            Map<String, Object> after = new LinkedHashMap<>();
            after.put("taskId", taskId);
            after.put("fileId", fileId);
            after.put("deleted", true);
            auditLogService.appendInternal(
                    user, "TASK_FILE_DELETED", "TASK", "TASK_DELETE_FILE",
                    "WORKBENCH_TASK", taskId, before, after, "SUCCESS"
            );
        }
        Map<String, Object> result = new LinkedHashMap<>();
        result.put("deleted", deleted > 0);
        return Result.success(result);
    }

    private boolean canEditTaskFiles(LoginUser user) {
        return user.getPermissions().stream().anyMatch(FILE_EDITOR_PERMISSIONS::contains);
    }

    private void recordTaskCreated(LoginUser user, String taskId, Map<String, Object> task) {
        Map<String, Object> after = new LinkedHashMap<>();
        after.put("taskId", taskId);
        after.put("title", task.get("title"));
        after.put("diseaseName", task.get("diseaseName"));
        after.put("status", task.get("status"));
        after.put("assignedTo", task.get("assignedTo"));
        after.put("versionNo", task.get("versionNo"));
        after.put("source", "前端任务工作区");
        after.put("request", "POST /api/workbench/tasks");
        auditLogService.appendInternal(
                user, "TASK_CREATED", "TASK", "TASK_CREATE",
                "WORKBENCH_TASK", taskId, null, after, "SUCCESS"
        );
    }

    private void recordTaskChanged(
            LoginUser user,
            String taskId,
            Map<String, Object> before,
            Map<String, Object> after
    ) {
        LinkedHashSet<String> changed = new LinkedHashSet<>();
        for (String key : before.keySet()) {
            if (!AUDIT_IGNORED_TASK_FIELDS.contains(key)
                    && !Objects.equals(before.get(key), after.get(key))) {
                changed.add(key);
            }
        }
        for (String key : after.keySet()) {
            if (!AUDIT_IGNORED_TASK_FIELDS.contains(key)
                    && !Objects.equals(before.get(key), after.get(key))) {
                changed.add(key);
            }
        }
        if (changed.isEmpty()) {
            return;
        }

        Map<String, Object> auditBefore = new LinkedHashMap<>();
        Map<String, Object> auditAfter = new LinkedHashMap<>();
        auditBefore.put("taskId", taskId);
        auditBefore.put("title", before.get("title"));
        auditBefore.put("status", before.get("status"));
        auditBefore.put("assignedTo", before.get("assignedTo"));
        auditAfter.put("taskId", taskId);
        auditAfter.put("title", after.get("title"));
        auditAfter.put("status", after.get("status"));
        auditAfter.put("assignedTo", after.get("assignedTo"));
        auditBefore.put("changedFields", new ArrayList<>(changed));
        auditAfter.put("changedFields", new ArrayList<>(changed));
        for (String key : changed) {
            auditBefore.put(key, summarizeAuditValue(before.get(key)));
            auditAfter.put(key, summarizeAuditValue(after.get(key)));
        }
        auditAfter.put("versionNo", after.get("versionNo"));
        auditAfter.put("source", "前端任务工作区");
        auditAfter.put("request", "POST /api/workbench/tasks");
        String action = inferTaskAction(before, after, changed);
        auditLogService.appendInternal(
                user, "TASK_UPDATED", "TASK", action,
                "WORKBENCH_TASK", taskId, auditBefore, auditAfter, "SUCCESS"
        );
    }

    private String inferTaskAction(
            Map<String, Object> before,
            Map<String, Object> after,
            Set<String> changed
    ) {
        if (changed.contains("lastInference")) {
            return "TASK_RERUN_AI_INFERENCE";
        }
        if (changed.contains("dispositionCompletedAt")) {
            return "TASK_DISPOSITION_COMPLETED";
        }
        if (changed.contains("warningSignals")) {
            return "TASK_UPDATE_WARNING_SIGNAL";
        }
        if (changed.contains("status") || changed.contains("pushChain")) {
            String status = String.valueOf(after.get("status"));
            String lastStage = lastPushStage(after);
            if ("INITIAL_APPROVED".equals(status)) {
                return "TASK_PUSH_FINAL_REVIEW";
            }
            if ("CONFIRMED".equals(status)) {
                return "TASK_FINAL_APPROVED";
            }
            if ("NEED_MORE_INFO".equals(status)) {
                return "TASK_RETURN_FOR_MORE_INFO";
            }
            if ("PENDING_REVIEW".equals(status) && "打回初审".equals(lastStage)) {
                return "TASK_RETURN_TO_INITIAL";
            }
            if ("PENDING_REVIEW".equals(status)) {
                return "TASK_INITIAL_REVIEW_OPEN";
            }
            if ("REJECTED".equals(status)) {
                return "TASK_REJECT";
            }
            if ("MERGED".equals(status)) {
                return "TASK_MERGE";
            }
            if (!Objects.equals(before.get("status"), after.get("status"))) {
                return "TASK_STATUS_CHANGE";
            }
        }
        if (changed.contains("taskCompleted")) {
            return "TASK_COMPLETION";
        }
        if (changed.contains("contactFollowUps")) {
            return "TASK_UPDATE_CONTACT_FOLLOW_UP";
        }
        if (changed.contains("sampleTracking")) {
            return "TASK_UPDATE_SAMPLE_TRACKING";
        }
        if (changed.contains("collaborationLogs")) {
            return "TASK_ADD_COLLABORATION";
        }
        return "TASK_MODIFY";
    }

    private String lastPushStage(Map<String, Object> task) {
        Object value = task.get("pushChain");
        if (!(value instanceof List<?> chain)) {
            return "";
        }
        for (int index = chain.size() - 1; index >= 0; index -= 1) {
            if (chain.get(index) instanceof Map<?, ?> item && item.get("stage") != null) {
                return String.valueOf(item.get("stage"));
            }
        }
        return "";
    }

    private Object summarizeAuditValue(Object value) {
        if (value == null) {
            return null;
        }
        String serialized;
        try {
            serialized = objectMapper.writeValueAsString(value);
        } catch (Exception exception) {
            serialized = String.valueOf(value);
        }
        if (serialized.length() <= 2400) {
            return value;
        }
        return serialized.substring(0, 2400) + "…（已截断，原始长度 " + serialized.length() + " 字符）";
    }

    private int versionOf(Map<String, Object> task) {
        Object value = task.get("versionNo");
        if (value instanceof Number number) {
            return number.intValue();
        }
        try {
            return Integer.parseInt(String.valueOf(value));
        } catch (NumberFormatException exception) {
            return 1;
        }
    }
}
