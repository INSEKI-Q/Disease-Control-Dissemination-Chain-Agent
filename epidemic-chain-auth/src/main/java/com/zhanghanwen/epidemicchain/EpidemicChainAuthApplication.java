package com.zhanghanwen.epidemicchain;

import com.zhanghanwen.epidemicchain.config.JwtProperties;
import org.mybatis.spring.annotation.MapperScan;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.context.properties.EnableConfigurationProperties;

@SpringBootApplication
@MapperScan("com.zhanghanwen.epidemicchain.auth.mapper")
@EnableConfigurationProperties(JwtProperties.class)
public class EpidemicChainAuthApplication {

    public static void main(String[] args) {
        SpringApplication.run(EpidemicChainAuthApplication.class, args);
    }
}
