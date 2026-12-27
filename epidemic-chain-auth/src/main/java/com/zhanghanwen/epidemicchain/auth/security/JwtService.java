package com.zhanghanwen.epidemicchain.auth.security;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.zhanghanwen.epidemicchain.common.exception.AuthException;
import com.zhanghanwen.epidemicchain.config.JwtProperties;
import org.springframework.stereotype.Service;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Clock;
import java.time.Instant;
import java.util.Base64;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.UUID;

/**
 * HS256 JWT 的课程级实现。
 *
 * 令牌只携带 userId(sub)、username、jti、iat、exp；角色、权限码和数据范围在每次请求时重新查询数据库，
 * 这样管理员修改权限后，旧 token 不会继续拥有旧权限。
 */
@Service
public class JwtService {

    private static final String ALGORITHM = "HS256";
    private static final String HMAC_ALGORITHM = "HmacSHA256";
    private static final Base64.Encoder BASE64_ENCODER = Base64.getUrlEncoder().withoutPadding();
    private static final Base64.Decoder BASE64_DECODER = Base64.getUrlDecoder();

    private final JwtProperties properties;
    private final ObjectMapper objectMapper;
    private final Clock clock;

    public JwtService(JwtProperties properties, ObjectMapper objectMapper, Clock clock) {
        if (properties.getSecret() == null || properties.getSecret().isBlank()) {
            throw new IllegalStateException("app.jwt.secret 不能为空");
        }
        this.properties = properties;
        this.objectMapper = objectMapper;
        this.clock = clock;
    }

    public IssuedToken issue(LoginUser user) {
        Instant now = Instant.now(clock);
        Instant expiresAt = now.plusSeconds(properties.getExpirationSeconds());
        String jti = UUID.randomUUID().toString();

        Map<String, Object> header = new LinkedHashMap<>();
        header.put("alg", ALGORITHM);
        header.put("typ", "JWT");

        Map<String, Object> payload = new LinkedHashMap<>();
        payload.put("sub", String.valueOf(user.getId()));
        payload.put("username", user.getUsername());
        payload.put("jti", jti);
        payload.put("iat", now.getEpochSecond());
        payload.put("exp", expiresAt.getEpochSecond());

        try {
            String encodedHeader = encodeJson(header);
            String encodedPayload = encodeJson(payload);
            String signingInput = encodedHeader + "." + encodedPayload;
            String signature = BASE64_ENCODER.encodeToString(hmac(signingInput));
            return new IssuedToken(signingInput + "." + signature, jti, expiresAt);
        } catch (Exception exception) {
            throw new IllegalStateException("登录令牌生成失败", exception);
        }
    }

    public JwtClaims parseToken(String token) {
        try {
            if (token == null || token.isBlank()) {
                throw invalidToken();
            }
            String[] parts = token.split("\\.");
            if (parts.length != 3) {
                throw invalidToken();
            }

            Map<String, Object> header = readJson(parts[0]);
            if (!ALGORITHM.equals(header.get("alg"))) {
                throw invalidToken();
            }

            String signingInput = parts[0] + "." + parts[1];
            byte[] actualSignature = BASE64_DECODER.decode(parts[2]);
            if (!MessageDigest.isEqual(hmac(signingInput), actualSignature)) {
                throw invalidToken();
            }

            Map<String, Object> payload = readJson(parts[1]);
            long expiresEpoch = number(payload.get("exp"));
            Instant expiresAt = Instant.ofEpochSecond(expiresEpoch);
            if (!expiresAt.isAfter(Instant.now(clock))) {
                throw invalidToken();
            }

            String subject = string(payload.get("sub"));
            String username = string(payload.get("username"));
            String jti = string(payload.get("jti"));
            if (subject.isBlank() || username.isBlank() || jti.isBlank()) {
                throw invalidToken();
            }

            long userId = Long.parseLong(subject);
            Instant issuedAt = Instant.ofEpochSecond(number(payload.get("iat")));
            return new JwtClaims(userId, username, jti, issuedAt, expiresAt);
        } catch (AuthException exception) {
            throw exception;
        } catch (Exception exception) {
            throw invalidToken();
        }
    }

    private String encodeJson(Map<String, Object> value) throws Exception {
        return BASE64_ENCODER.encodeToString(objectMapper.writeValueAsBytes(value));
    }

    private Map<String, Object> readJson(String encoded) throws Exception {
        return objectMapper.readValue(
                BASE64_DECODER.decode(encoded),
                new TypeReference<Map<String, Object>>() {
                }
        );
    }

    private byte[] hmac(String signingInput) throws Exception {
        Mac mac = Mac.getInstance(HMAC_ALGORITHM);
        mac.init(new SecretKeySpec(
                properties.getSecret().getBytes(StandardCharsets.UTF_8),
                HMAC_ALGORITHM
        ));
        return mac.doFinal(signingInput.getBytes(StandardCharsets.UTF_8));
    }

    private static String string(Object value) {
        return value == null ? "" : String.valueOf(value);
    }

    private static long number(Object value) {
        if (value instanceof Number number) {
            return number.longValue();
        }
        return Long.parseLong(String.valueOf(value));
    }

    private static AuthException invalidToken() {
        return new AuthException(AuthException.UNAUTHENTICATED, "未登录或登录已失效");
    }

    public record IssuedToken(String value, String jti, Instant expiresAt) {
    }
}
