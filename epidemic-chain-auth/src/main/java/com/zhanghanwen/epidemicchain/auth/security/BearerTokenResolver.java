package com.zhanghanwen.epidemicchain.auth.security;

import org.springframework.stereotype.Component;

@Component
public class BearerTokenResolver {

    public String resolve(String authorizationHeader) {
        if (authorizationHeader == null || !authorizationHeader.startsWith("Bearer ")) {
            return null;
        }
        String token = authorizationHeader.substring("Bearer ".length()).trim();
        return token.isEmpty() ? null : token;
    }
}
