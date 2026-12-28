package com.zhanghanwen.epidemicchain.report.config;

import lombok.Getter;
import lombok.Setter;
import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * 模块13 导出文件根目录。
 */
@Getter
@Setter
@ConfigurationProperties(prefix = "app.report")
public class ReportStorageProperties {

    private String storageRoot = "./data/reports";
}
