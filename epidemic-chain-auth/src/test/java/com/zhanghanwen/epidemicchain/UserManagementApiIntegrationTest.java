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
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import java.nio.charset.StandardCharsets;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class UserManagementApiIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private SysUserMapper sysUserMapper;

    @Autowired
    private UserPermissionMapper userPermissionMapper;

    @Autowired
    private AuditLogMapper auditLogMapper;

    @Autowired
    private PasswordEncoder passwordEncoder;

    @Test
    void createUserCreatesAccountPermissionsAndAudit() throws Exception {
        String adminToken = token("admin", "Admin@12345");
        String username = uniqueUsername("reviewer");
        String password = "InitPass@12345";

        MvcResult result = mockMvc.perform(post("/api/admin/users")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(userJson(username, "测试复核员", "CDC3301", password, "研判复核人员", "330100")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.code").value(200))
                .andReturn();

        JsonNode body = json(result);
        assertThat(body.path("data").size()).isEqualTo(3);
        long userId = body.path("data").path("userId").asLong();
        assertThat(userId).isPositive();
        assertThat(body.path("data").path("username").asText()).isEqualTo(username);
        assertThat(body.path("data").path("status").asText()).isEqualTo("ACTIVE");

        SysUser user = sysUserMapper.selectById(userId);
        assertThat(user).isNotNull();
        assertThat(user.getPasswordHash()).isNotEqualTo(password);
        assertThat(passwordEncoder.matches(password, user.getPasswordHash())).isTrue();
        assertThat(user.getStatus()).isEqualTo("ACTIVE");
        assertThat(user.getOrgCode()).isEqualTo("CDC3301");

        List<UserPermission> permissions = userPermissionMapper.selectList(
                Wrappers.<UserPermission>lambdaQuery()
                        .eq(UserPermission::getUserId, userId)
                        .eq(UserPermission::getStatus, "ACTIVE")
        );
        assertThat(permissions).hasSize(2);
        assertThat(permissions).allMatch(permission -> permission.getRoleCode().equals("研判复核人员"));
        assertThat(permissions).allMatch(permission -> permission.getDataScope().equals("330100"));
        assertThat(permissions).allMatch(permission -> permission.getGrantedBy() == 1L);
        assertThat(permissions).extracting(UserPermission::getPermissionCode)
                .containsExactlyInAnyOrder("link:initial_review", "query:read");

        Long auditCount = auditLogMapper.selectCount(
                Wrappers.<AuditLog>lambdaQuery()
                        .eq(AuditLog::getModule, "USER_MGMT")
                        .eq(AuditLog::getAction, "CREATE_USER")
                        .eq(AuditLog::getObjectId, String.valueOf(userId))
        );
        assertThat(auditCount).isEqualTo(1L);

        // 新建账号可以登录，权限来自刚刚写入的 user_permission。
        MvcResult login = login(username, password);
        assertThat(login.getResponse().getStatus()).isEqualTo(200);
        assertThat(json(login).path("data").path("roleCode").asText()).isEqualTo("研判复核人员");
        assertThat(json(login).path("data").path("dataScope").asText()).isEqualTo("330100");
    }

    @Test
    void createUserRejectsInvalidPasswordAndInvalidRole() throws Exception {
        String adminToken = token("admin", "Admin@12345");
        String username = uniqueUsername("invalid");

        MvcResult badPassword = mockMvc.perform(post("/api/admin/users")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(userJson(username, "参数测试", "CDC3301", "short", "研判复核人员", "330100")))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value(400))
                .andReturn();
        assertThat(badPassword.getResponse().getHeader("X-Biz-Code")).isEqualTo("USER-4001");
        assertThat(json(badPassword).path("message").asText()).isEqualTo("参数或初始密码格式错误");

        MvcResult badRole = mockMvc.perform(post("/api/admin/users")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(userJson(uniqueUsername("role"), "参数测试", "CDC3301", "InitPass@12345", "不存在的角色", "330100")))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value(400))
                .andReturn();
        assertThat(badRole.getResponse().getHeader("X-Biz-Code")).isEqualTo("USER-4001");
    }

    @Test
    void createUserRejectsDuplicateUsernameAndNonAdmin() throws Exception {
        String adminToken = token("admin", "Admin@12345");
        MvcResult duplicate = mockMvc.perform(post("/api/admin/users")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(userJson("reviewer", "重复账号", "CDC3301", "InitPass@12345", "研判复核人员", "330100")))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value(409))
                .andReturn();
        assertThat(duplicate.getResponse().getHeader("X-Biz-Code")).isEqualTo("USER-4091");
        assertThat(json(duplicate).path("message").asText()).isEqualTo("用户名已存在");

        String reviewerToken = token("reviewer", "Review@12345");
        mockMvc.perform(post("/api/admin/users")
                        .header("Authorization", "Bearer " + reviewerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(userJson(uniqueUsername("forbidden"), "无权创建", "CDC3301", "InitPass@12345", "研判复核人员", "330100")))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value(403));

        mockMvc.perform(post("/api/admin/users")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(userJson(uniqueUsername("anonymous"), "未登录创建", "CDC3301", "InitPass@12345", "研判复核人员", "330100")))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void assignRoleReplacesPermissionsAndOldTokenUsesNewPermissions() throws Exception {
        String adminToken = token("admin", "Admin@12345");
        String username = uniqueUsername("assign");
        String password = "InitPass@12345";
        long userId = createUser(adminToken, username, password, "研判复核人员");
        String oldUserToken = token(username, password);

        mockMvc.perform(get("/test/secure/initial")
                        .header("Authorization", "Bearer " + oldUserToken))
                .andExpect(status().isOk());
        mockMvc.perform(get("/test/secure/final")
                        .header("Authorization", "Bearer " + oldUserToken))
                .andExpect(status().isForbidden());

        MvcResult result = mockMvc.perform(put("/api/admin/users/{userId}/role", userId)
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "roleCode", "专家/科室负责人",
                                "dataScope", "330100"
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.code").value(200))
                .andReturn();
        JsonNode body = json(result);
        assertThat(body.path("data").size()).isEqualTo(3);
        assertThat(body.path("data").path("userId").asLong()).isEqualTo(userId);
        assertThat(body.path("data").path("roleCode").asText()).isEqualTo("专家/科室负责人");
        assertThat(body.path("data").path("dataScope").asText()).isEqualTo("330100");

        List<UserPermission> permissions = userPermissionMapper.selectList(
                Wrappers.<UserPermission>lambdaQuery()
                        .eq(UserPermission::getUserId, userId)
                        .eq(UserPermission::getStatus, "ACTIVE")
        );
        assertThat(permissions).hasSize(2);
        assertThat(permissions).allMatch(permission -> permission.getRoleCode().equals("专家/科室负责人"));
        assertThat(permissions).extracting(UserPermission::getPermissionCode)
                .containsExactlyInAnyOrder("link:final_approve", "query:read");

        // 权限每次请求重新查询，所以旧 token 也立即按新授权生效。
        mockMvc.perform(get("/test/secure/initial")
                        .header("Authorization", "Bearer " + oldUserToken))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/test/secure/final")
                        .header("Authorization", "Bearer " + oldUserToken))
                .andExpect(status().isOk());
    }

    @Test
    void assignRoleHandlesNotFoundStatusConflictAndUnauthorized() throws Exception {
        String adminToken = token("admin", "Admin@12345");
        MvcResult notFound = mockMvc.perform(put("/api/admin/users/{userId}/role", 999999)
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "roleCode", "研判复核人员",
                                "dataScope", "330100"
                        ))))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value(404))
                .andReturn();
        assertThat(notFound.getResponse().getHeader("X-Biz-Code")).isEqualTo("USER-4041");

        SysUser disabled = sysUserMapper.selectOne(
                Wrappers.<SysUser>lambdaQuery().eq(SysUser::getUsername, "disabled_user")
        );
        MvcResult conflict = mockMvc.perform(put("/api/admin/users/{userId}/role", disabled.getId())
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "roleCode", "研判复核人员",
                                "dataScope", "330100"
                        ))))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value(409))
                .andReturn();
        assertThat(conflict.getResponse().getHeader("X-Biz-Code")).isEqualTo("USER-4092");

        String reviewerToken = token("reviewer", "Review@12345");
        mockMvc.perform(put("/api/admin/users/{userId}/role", 1)
                        .header("Authorization", "Bearer " + reviewerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "roleCode", "研判复核人员",
                                "dataScope", "330100"
                        ))))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value(403));

        mockMvc.perform(put("/api/admin/users/{userId}/role", 1)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "roleCode", "研判复核人员",
                                "dataScope", "330100"
                        ))))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void invalidRoleLeavesExistingAuthorizationUnchanged() throws Exception {
        String adminToken = token("admin", "Admin@12345");
        String username = uniqueUsername("keepold");
        String password = "InitPass@12345";
        long userId = createUser(adminToken, username, password, "研判复核人员");
        String userToken = token(username, password);

        mockMvc.perform(put("/api/admin/users/{userId}/role", userId)
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "roleCode", "不存在的角色",
                                "dataScope", "330100"
                        ))))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value(400));

        // 授权配置失败时，原角色与原数据范围不变。
        List<UserPermission> permissions = userPermissionMapper.selectList(
                Wrappers.<UserPermission>lambdaQuery()
                        .eq(UserPermission::getUserId, userId)
                        .eq(UserPermission::getStatus, "ACTIVE")
        );
        assertThat(permissions).hasSize(2);
        assertThat(permissions).allMatch(permission -> permission.getRoleCode().equals("研判复核人员"));
        assertThat(permissions).extracting(UserPermission::getPermissionCode)
                .containsExactlyInAnyOrder("link:initial_review", "query:read");
        mockMvc.perform(get("/test/secure/initial")
                        .header("Authorization", "Bearer " + userToken))
                .andExpect(status().isOk());
    }

    private long createUser(String adminToken, String username, String password, String roleCode) throws Exception {
        MvcResult result = mockMvc.perform(post("/api/admin/users")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(userJson(username, "测试用户", "CDC3301", password, roleCode, "330100")))
                .andExpect(status().isOk())
                .andReturn();
        return json(result).path("data").path("userId").asLong();
    }

    private String userJson(
            String username,
            String realName,
            String orgCode,
            String password,
            String roleCode,
            String dataScope
    ) throws Exception {
        Map<String, String> body = new LinkedHashMap<>();
        body.put("username", username);
        body.put("realName", realName);
        body.put("orgCode", orgCode);
        body.put("initialPassword", password);
        body.put("roleCode", roleCode);
        body.put("dataScope", dataScope);
        return objectMapper.writeValueAsString(body);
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

    private String uniqueUsername(String prefix) {
        return "m2_" + prefix + "_" + UUID.randomUUID().toString().replace("-", "").substring(0, 10);
    }
}
