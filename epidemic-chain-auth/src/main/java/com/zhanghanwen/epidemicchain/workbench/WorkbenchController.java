package com.zhanghanwen.epidemicchain.workbench;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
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
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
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

    @GetMapping("/tasks")
    public Result<List<Map<String, Object>>> listTasks() throws Exception {
        LoginUser user = SecurityUtils.currentUser();
        List<String> rows = jdbcTemplate.queryForList(
                "SELECT task_json FROM workbench_task ORDER BY updated_at DESC", String.class
        );
        List<Map<String, Object>> tasks = new ArrayList<>();
        for (String row : rows) {
            tasks.add(objectMapper.readValue(row, new TypeReference<Map<String, Object>>() {}));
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
        List<String> existingRows = jdbcTemplate.queryForList(
                "SELECT task_json FROM workbench_task WHERE id = ? FOR UPDATE", String.class, taskId
        );
        if (!existingRows.isEmpty()) {
            Map<String, Object> existing = objectMapper.readValue(
                    existingRows.get(0), new TypeReference<Map<String, Object>>() {}
            );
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
        return Result.success(result);
    }

    @DeleteMapping("/tasks/{taskId}/files/{fileId}")
    public Result<Map<String, Object>> deleteTaskFile(
            @PathVariable String taskId,
            @PathVariable String fileId
    ) {
        LoginUser user = SecurityUtils.currentUser();
        if (!canEditTaskFiles(user)) {
            throw new AuthException(AuthException.FORBIDDEN, "只有数据管理员和初审/终审人员可以删除任务文件");
        }
        int deleted = jdbcTemplate.update(
                "DELETE FROM workbench_task_file WHERE id = ? AND task_id = ?", fileId, taskId
        );
        Map<String, Object> result = new LinkedHashMap<>();
        result.put("deleted", deleted > 0);
        return Result.success(result);
    }

    private boolean canEditTaskFiles(LoginUser user) {
        return user.getPermissions().stream().anyMatch(FILE_EDITOR_PERMISSIONS::contains);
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
