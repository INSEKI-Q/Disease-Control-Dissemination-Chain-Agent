package com.zhanghanwen.epidemicchain.auth.security;

import org.springframework.stereotype.Service;

import java.time.Instant;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/**
 * 单机课程实现的 token 黑名单。
 *
 * 文档的运行环境是“本机或校内单机演示，不做高可用和分布式部署”，因此这里用内存保存已注销的 jti。
 * 如果后续部署多实例或 Redis，把本类替换为 Redis 的 SETEX blacklist:{jti} 即可，登录/退出接口语义不变。
 */
@Service
public class TokenBlacklistService {

    private final Map<String, Instant> revokedTokens = new ConcurrentHashMap<>();

    public void revoke(String jti, Instant expiresAt) {
        if (jti != null && !jti.isBlank() && expiresAt != null) {
            revokedTokens.put(jti, expiresAt);
        }
    }

    public boolean isRevoked(String jti) {
        if (jti == null || jti.isBlank()) {
            return false;
        }
        Instant expiresAt = revokedTokens.get(jti);
        if (expiresAt == null) {
            return false;
        }
        if (!expiresAt.isAfter(Instant.now())) {
            revokedTokens.remove(jti, expiresAt);
            return false;
        }
        return true;
    }
}
