package com.zhanghanwen.epidemicchain.auth.security;

import java.time.Instant;

public record JwtClaims(
        long userId,
        String username,
        String jti,
        Instant issuedAt,
        Instant expiresAt
) {
}
