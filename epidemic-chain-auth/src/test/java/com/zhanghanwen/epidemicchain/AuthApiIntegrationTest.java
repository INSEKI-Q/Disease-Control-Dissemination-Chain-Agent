package com.zhanghanwen.epidemicchain;

import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.zhanghanwen.epidemicchain.auth.entity.SysUser;
import com.zhanghanwen.epidemicchain.auth.mapper.SysUserMapper;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import java.nio.charset.StandardCharsets;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class AuthApiIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private SysUserMapper sysUserMapper;

    @Test
    void loginSuccessReturnsDocumentedFields() throws Exception {
        MvcResult result = login("reviewer", "Review@12345");

        assertThat(result.getResponse().getStatus()).isEqualTo(200);
        JsonNode body = json(result);
        assertThat(body.path("code").asInt()).isEqualTo(200);
        assertThat(body.path("message").asText()).isEqualTo("success");
        assertThat(body.path("data").size()).isEqualTo(5);
        assertThat(body.path("data").path("userId").asLong()).isEqualTo(3L);
        assertThat(body.path("data").path("username").asText()).isEqualTo("reviewer");
        assertThat(body.path("data").path("roleCode").asText()).isEqualTo("研判复核人员");
        assertThat(body.path("data").path("dataScope").asText()).isEqualTo("330100");
        assertThat(body.path("data").path("token").asText()).isNotBlank();
    }

    @Test
    void invalidPasswordFormatReturns400WithBizCode() throws Exception {
        MvcResult result = login("reviewer", "wrong");

        assertThat(result.getResponse().getStatus()).isEqualTo(400);
        assertThat(result.getResponse().getHeader("X-Biz-Code")).isEqualTo("AUTH-4001");
        JsonNode body = json(result);
        assertThat(body.path("code").asInt()).isEqualTo(400);
        assertThat(body.path("message").asText()).isEqualTo("密码格式错误");
    }

    @Test
    void wrongPasswordAndUnknownUserHaveSame401Message() throws Exception {
        MvcResult wrongPassword = login("reviewer", "Wrong@12345");
        MvcResult unknownUser = login("ghost_user", "Wrong@12345");

        assertThat(wrongPassword.getResponse().getStatus()).isEqualTo(401);
        assertThat(unknownUser.getResponse().getStatus()).isEqualTo(401);
        assertThat(json(wrongPassword).path("message").asText()).isEqualTo("用户名或密码错误");
        assertThat(json(unknownUser).path("message").asText()).isEqualTo("用户名或密码错误");
        assertThat(wrongPassword.getResponse().getHeader("X-Biz-Code")).isEqualTo("AUTH-4011");
        assertThat(unknownUser.getResponse().getHeader("X-Biz-Code")).isEqualTo("AUTH-4011");
    }

    @Test
    void disabledOrLockedAccountCannotLogin() throws Exception {
        assertThat(login("disabled_user", "Disabled@12345").getResponse().getStatus()).isEqualTo(401);
        assertThat(login("locked_user", "Locked@12345").getResponse().getStatus()).isEqualTo(401);
    }

    @Test
    void logoutMakesOldTokenInvalid() throws Exception {
        String token = token("reviewer", "Review@12345");

        mockMvc.perform(post("/api/auth/logout")
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.code").value(200))
                .andExpect(jsonPath("$.data.logoutSuccess").value(true));

        mockMvc.perform(post("/api/auth/logout")
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isUnauthorized())
                .andExpect(header().string("X-Biz-Code", "AUTH-4012"))
                .andExpect(jsonPath("$.message").value("未登录或登录已失效"));
    }

    @Test
    void missingOrTamperedTokenReturns401() throws Exception {
        mockMvc.perform(post("/api/auth/logout"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value(401));

        String token = token("reviewer", "Review@12345");
        // Appending a character always destroys the base64url signature. Flipping the
        // final base64 character can be a no-op when only unused padding bits change.
        String tampered = token + "x";
        mockMvc.perform(post("/api/auth/logout")
                        .header("Authorization", "Bearer " + tampered))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.message").value("未登录或登录已失效"));
    }

    @Test
    void authenticatedRequestUsesPermissionCodes() throws Exception {
        String reviewerToken = token("reviewer", "Review@12345");
        String auditorToken = token("auditor", "Audit@12345");

        mockMvc.perform(get("/test/secure/audit"))
                .andExpect(status().isUnauthorized());

        mockMvc.perform(get("/test/secure/audit")
                        .header("Authorization", "Bearer " + reviewerToken))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.message").value("无权限"));

        mockMvc.perform(get("/test/secure/audit")
                        .header("Authorization", "Bearer " + auditorToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data").value("audit-ok"));
    }

    @Test
    void accountStatusChangeInvalidatesExistingToken() throws Exception {
        String token = token("reviewer", "Review@12345");
        SysUser user = sysUserMapper.selectOne(
                Wrappers.<SysUser>lambdaQuery().eq(SysUser::getUsername, "reviewer")
        );
        try {
            sysUserMapper.update(
                    null,
                    Wrappers.<SysUser>lambdaUpdate()
                            .eq(SysUser::getId, user.getId())
                            .set(SysUser::getStatus, "DISABLED")
            );
            mockMvc.perform(get("/test/secure/audit")
                            .header("Authorization", "Bearer " + token))
                    .andExpect(status().isUnauthorized());
        } finally {
            sysUserMapper.update(
                    null,
                    Wrappers.<SysUser>lambdaUpdate()
                            .eq(SysUser::getId, user.getId())
                            .set(SysUser::getStatus, "ACTIVE")
            );
        }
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
}
