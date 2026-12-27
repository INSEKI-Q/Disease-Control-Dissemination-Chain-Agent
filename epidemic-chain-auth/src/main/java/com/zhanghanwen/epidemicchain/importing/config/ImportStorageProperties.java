package com.zhanghanwen.epidemicchain.importing.config;

import lombok.Data;
import org.springframework.boot.context.properties.ConfigurationProperties;

@Data
@ConfigurationProperties(prefix = "app.import")
public class ImportStorageProperties {

    /**
     * 原始文件、解析结果、错误报告的本地归档根目录。
     */
    private String storageRoot = "./data/imports";
}
