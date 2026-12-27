package com.zhanghanwen.epidemicchain;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.zhanghanwen.epidemicchain.auth.security.JwtClaims;
import com.zhanghanwen.epidemicchain.auth.security.JwtService;
import com.zhanghanwen.epidemicchain.auth.security.LoginUser;
import com.zhanghanwen.epidemicchain.common.exception.AuthException;
import com.zhanghanwen.epidemicchain.config.JwtProperties;
import org.junit.jupiter.api.Test;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class JwtServiceTest {

    @Test
    void issuedTokenCanBeParsedWithSameClock() {
        Instant now = Instant.parse("2026-12-27T00:00:00Z");
        JwtService service = serviceAt(now, 60);
        JwtService.IssuedToken issued = service.issue(user());

        JwtClaims claims = service.parseToken(issued.value());

        assertThat(claims.userId()).isEqualTo(1L);
        assertThat(claims.username()).isEqualTo("tester");
        assertThat(claims.jti()).isEqualTo(issued.jti());
        assertThat(claims.expiresAt()).isEqualTo(issued.expiresAt());
    }

    @Test
    void expiredTokenIsRejected() {
        Instant now = Instant.parse("2026-12-27T00:00:00Z");
        JwtService issuing = serviceAt(now, 60);
        String token = issuing.issue(user()).value();

        JwtService later = serviceAt(now.plusSeconds(61), 60);
        assertThatThrownBy(() -> later.parseToken(token))
                .isInstanceOf(AuthException.class)
                .extracting(ex -> ((AuthException) ex).getBusinessCode())
                .isEqualTo(AuthException.UNAUTHENTICATED);
    }

    @Test
    void tamperedTokenIsRejected() {
        Instant now = Instant.parse("2026-12-27T00:00:00Z");
        JwtService service = serviceAt(now, 60);
        String token = service.issue(user()).value();
        String tampered = token.substring(0, token.length() - 1)
                + (token.endsWith("A") ? "B" : "A");

        assertThatThrownBy(() -> service.parseToken(tampered))
                .isInstanceOf(AuthException.class);
    }

    private JwtService serviceAt(Instant now, long expirationSeconds) {
        JwtProperties properties = new JwtProperties();
        properties.setSecret("test-secret-test-secret-test-secret-test-secret");
        properties.setExpirationSeconds(expirationSeconds);
        return new JwtService(
                properties,
                new ObjectMapper(),
                Clock.fixed(now, ZoneOffset.UTC)
        );
    }

    private LoginUser user() {
        return new LoginUser(
                1L, "tester", "hash", "测试用户", "CDC3301", "330100", "ACTIVE",
                "研判复核人员", "330100", List.of("link:initial_review")
        );
    }
}
