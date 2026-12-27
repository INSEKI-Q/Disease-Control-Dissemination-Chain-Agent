package com.zhanghanwen.epidemicchain.config;

import lombok.Data;
import org.springframework.boot.context.properties.ConfigurationProperties;

@Data
@ConfigurationProperties(prefix = "app.jwt")
public class JwtProperties {

    /**
     * HS256 签名密钥。生产环境应通过 JWT_SECRET 环境变量覆盖，不要提交到代码库。
     */
    private String secret;

    /**
     * 登录令牌有效期，默认 7200 秒（2 小时）。
     */
    private long expirationSeconds = 7200;
}
