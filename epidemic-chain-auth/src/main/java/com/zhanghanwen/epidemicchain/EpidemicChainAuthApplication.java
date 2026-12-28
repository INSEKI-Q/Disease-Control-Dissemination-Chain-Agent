package com.zhanghanwen.epidemicchain;

import com.zhanghanwen.epidemicchain.config.JwtProperties;
import com.zhanghanwen.epidemicchain.importing.config.ImportStorageProperties;
import com.zhanghanwen.epidemicchain.report.config.ReportStorageProperties;
import org.mybatis.spring.annotation.MapperScan;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.context.properties.EnableConfigurationProperties;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;

@SpringBootApplication
@MapperScan({
        "com.zhanghanwen.epidemicchain.auth.mapper",
        "com.zhanghanwen.epidemicchain.importing.mapper",
        "com.zhanghanwen.epidemicchain.query.mapper",
        "com.zhanghanwen.epidemicchain.review.mapper",
        "com.zhanghanwen.epidemicchain.report.mapper",
        "com.zhanghanwen.epidemicchain.task.mapper",
        "com.zhanghanwen.epidemicchain.audit.mapper"
})
@EnableConfigurationProperties({JwtProperties.class, ImportStorageProperties.class, ReportStorageProperties.class})
public class EpidemicChainAuthApplication {

    public static void main(String[] args) {
        if (System.getProperty("pdfbox.fontcache") == null) {
            Path cacheDirectory = Path.of(System.getProperty("user.dir"), ".pdfbox-cache").toAbsolutePath();
            try {
                Files.createDirectories(cacheDirectory);
                System.setProperty("pdfbox.fontcache", cacheDirectory.toString());
            } catch (IOException ignored) {
                // PDF 文本抽取仍可工作，只是不会复用字体缓存。
            }
        }
        SpringApplication.run(EpidemicChainAuthApplication.class, args);
    }
}
