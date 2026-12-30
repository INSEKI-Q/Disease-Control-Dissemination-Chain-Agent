package com.zhanghanwen.epidemicchain.workbench;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.zhanghanwen.epidemicchain.audit.service.AuditLogService;
import com.zhanghanwen.epidemicchain.auth.security.LoginUser;
import com.zhanghanwen.epidemicchain.auth.security.SecurityUtils;
import com.zhanghanwen.epidemicchain.common.api.Result;
import com.zhanghanwen.epidemicchain.common.exception.AuthException;
import com.zhanghanwen.epidemicchain.importing.parser.DocumentBlock;
import com.zhanghanwen.epidemicchain.importing.parser.ImportFileParser;
import com.zhanghanwen.epidemicchain.importing.parser.ParsedDataset;
import com.zhanghanwen.epidemicchain.importing.parser.ParsedDocument;
import com.zhanghanwen.epidemicchain.importing.parser.ParsedImport;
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
    private final ImportFileParser importFileParser;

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

    /**
     * 读取指定任务自己的上传文件，返回可预览结构以及可供 Agent 使用的七类解析结果。
     * 普通用户仍只能读取推送给自己的任务；不会读取其他任务的文件。
     */
    @GetMapping("/tasks/{taskId}/dataset")
    public Result<Map<String, Object>> getTaskDataset(@PathVariable String taskId) {
        LoginUser user = SecurityUtils.currentUser();
        requireTaskAccess(user, taskId);
        List<Map<String, Object>> rows = jdbcTemplate.queryForList(
                "SELECT id, file_name, kind, label, content, size_bytes, uploaded_by, "
                        + "DATE_FORMAT(created_at, '%Y-%m-%dT%H:%i:%s') AS created_at_text "
                        + "FROM workbench_task_file WHERE task_id = ? ORDER BY created_at, id",
                taskId
        );
        List<Map<String, Object>> files = new ArrayList<>();
        List<Map<String, Object>> warnings = new ArrayList<>();
        for (Map<String, Object> row : rows) {
            String fileId = String.valueOf(row.get("id"));
            String name = String.valueOf(row.get("file_name"));
            String kind = row.get("kind") == null ? "txt" : String.valueOf(row.get("kind"));
            Map<String, Object> file = new LinkedHashMap<>();
            file.put("id", fileId);
            file.put("name", name);
            file.put("kind", kind);
            file.put("label", row.get("label"));
            file.put("sizeBytes", row.get("size_bytes"));
            file.put("uploadedBy", row.get("uploaded_by"));
            file.put("createdAt", row.get("created_at_text"));
            try {
                Object rawContent = row.get("content");
                if (!(rawContent instanceof byte[] bytes) || bytes.length == 0) {
                    throw new IllegalArgumentException("文件内容为空或尚未上传");
                }
                ParsedImport parsed = importFileParser.parse(kind, bytes);
                List<Map<String, Object>> datasets = datasetPayload(parsed);
                List<Map<String, Object>> documents = documentPayload(parsed);
                file.put("datasets", datasets);
                file.put("documents", documents);
                if (!datasets.isEmpty()) {
                    file.put("preview", tablePreview(name, datasets));
                } else if (!documents.isEmpty()) {
                    file.put("preview", documentPreview(name, documents));
                } else {
                    file.put("preview", textPreview(name, List.of("文件已上传，但未解析出可展示的内容。")));
                }
            } catch (Exception exception) {
                String message = exception.getMessage() == null ? exception.getClass().getSimpleName() : exception.getMessage();
                Map<String, Object> warning = new LinkedHashMap<>();
                warning.put("fileId", fileId);
                warning.put("fileName", name);
                warning.put("message", message);
                warnings.add(warning);
                file.put("parseError", message);
                file.put("datasets", List.of());
                file.put("documents", List.of());
                file.put("preview", textPreview(name, List.of("文件已上传，但当前无法解析预览：" + message)));
            }
            files.add(file);
        }
        Map<String, Object> result = new LinkedHashMap<>();
        result.put("taskId", taskId);
        result.put("files", files);
        result.put("warnings", warnings);
        return Result.success(result);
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
        return GLOBAL_VIEW_USERS.contains(user.getUsername())
                || user.getPermissions().stream().anyMatch(FILE_EDITOR_PERMISSIONS::contains);
    }

    private void requireTaskAccess(LoginUser user, String taskId) {
        if (taskId == null || taskId.isBlank()) {
            throw new AuthException("WORKBENCH-4000", "任务缺少 id");
        }
        List<String> rows = jdbcTemplate.queryForList(
                "SELECT task_json FROM workbench_task WHERE id = ?", String.class, taskId
        );
        if (rows.isEmpty()) {
            throw new AuthException("WORKBENCH-4040", "任务不存在");
        }
        try {
            Map<String, Object> task = objectMapper.readValue(
                    rows.get(0), new TypeReference<Map<String, Object>>() {}
            );
            if (!GLOBAL_VIEW_USERS.contains(user.getUsername())
                    && !user.getUsername().equals(String.valueOf(task.get("assignedTo")))) {
                throw new AuthException(AuthException.FORBIDDEN, "无权限查看该任务文件");
            }
        } catch (AuthException exception) {
            throw exception;
        } catch (Exception exception) {
            throw new AuthException("WORKBENCH-5000", "任务文件读取失败");
        }
    }

    private List<Map<String, Object>> datasetPayload(ParsedImport parsed) {
        List<Map<String, Object>> datasets = new ArrayList<>();
        for (ParsedDataset dataset : parsed.datasets()) {
            Map<String, Object> item = new LinkedHashMap<>();
            item.put("dataType", dataset.dataType());
            item.put("label", dataset.label());
            item.put("sheetName", dataset.sheetName());
            item.put("columns", dataset.headers());
            item.put("rows", dataset.rows());
            datasets.add(item);
        }
        return datasets;
    }

    private List<Map<String, Object>> documentPayload(ParsedImport parsed) {
        List<Map<String, Object>> documents = new ArrayList<>();
        for (ParsedDocument document : parsed.documents()) {
            Map<String, Object> item = new LinkedHashMap<>();
            item.put("documentType", document.documentType());
            List<Map<String, Object>> blocks = new ArrayList<>();
            for (DocumentBlock block : document.blocks()) {
                Map<String, Object> value = new LinkedHashMap<>();
                value.put("paragraphNo", block.paragraphNo());
                value.put("pageNo", block.pageNo());
                value.put("text", block.text());
                blocks.add(value);
            }
            item.put("blocks", blocks);
            documents.add(item);
        }
        return documents;
    }

    private Map<String, Object> tablePreview(String name, List<Map<String, Object>> datasets) {
        List<Map<String, Object>> sheets = new ArrayList<>();
        for (Map<String, Object> dataset : datasets) {
            Map<String, Object> sheet = new LinkedHashMap<>();
            String sheetName = dataset.get("sheetName") == null ? String.valueOf(dataset.get("label")) : String.valueOf(dataset.get("sheetName"));
            sheet.put("name", sheetName);
            List<String> columns = castStringList(dataset.get("columns"));
            sheet.put("columns", columns);
            List<Map<String, String>> rows = castRowList(dataset.get("rows"));
            List<List<String>> arrays = new ArrayList<>();
            for (Map<String, String> row : rows) {
                List<String> cells = new ArrayList<>();
                for (String column : columns) {
                    cells.add(row.get(column) == null ? "" : row.get(column));
                }
                arrays.add(cells);
            }
            sheet.put("rows", arrays);
            sheets.add(sheet);
        }
        Map<String, Object> preview = new LinkedHashMap<>();
        preview.put("type", "table");
        preview.put("title", name);
        preview.put("sheets", sheets);
        return preview;
    }

    private Map<String, Object> documentPreview(String name, List<Map<String, Object>> documents) {
        List<Map<String, Object>> paragraphs = new ArrayList<>();
        for (Map<String, Object> document : documents) {
            List<Map<String, Object>> blocks = castBlockList(document.get("blocks"));
            paragraphs.addAll(blocks);
        }
        Map<String, Object> preview = new LinkedHashMap<>();
        preview.put("type", "text");
        preview.put("title", name);
        preview.put("paragraphs", paragraphs);
        return preview;
    }

    private Map<String, Object> textPreview(String name, List<String> lines) {
        List<Map<String, Object>> paragraphs = new ArrayList<>();
        for (String line : lines) {
            Map<String, Object> paragraph = new LinkedHashMap<>();
            paragraph.put("text", line);
            paragraphs.add(paragraph);
        }
        Map<String, Object> preview = new LinkedHashMap<>();
        preview.put("type", "text");
        preview.put("title", name);
        preview.put("paragraphs", paragraphs);
        return preview;
    }

    @SuppressWarnings("unchecked")
    private List<String> castStringList(Object value) {
        return value instanceof List<?> list
                ? list.stream().map(item -> item == null ? "" : String.valueOf(item)).toList()
                : List.of();
    }

    @SuppressWarnings("unchecked")
    private List<Map<String, String>> castRowList(Object value) {
        if (!(value instanceof List<?> list)) {
            return List.of();
        }
        List<Map<String, String>> rows = new ArrayList<>();
        for (Object item : list) {
            if (item instanceof Map<?, ?> map) {
                Map<String, String> row = new LinkedHashMap<>();
                for (Map.Entry<?, ?> entry : map.entrySet()) {
                    row.put(String.valueOf(entry.getKey()), entry.getValue() == null ? null : String.valueOf(entry.getValue()));
                }
                rows.add(row);
            }
        }
        return rows;
    }

    @SuppressWarnings("unchecked")
    private List<Map<String, Object>> castBlockList(Object value) {
        if (!(value instanceof List<?> list)) {
            return List.of();
        }
        List<Map<String, Object>> blocks = new ArrayList<>();
        for (Object item : list) {
            if (item instanceof Map<?, ?> map) {
                Map<String, Object> block = new LinkedHashMap<>();
                map.forEach((key, val) -> block.put(String.valueOf(key), val));
                blocks.add(block);
            }
        }
        return blocks;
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
