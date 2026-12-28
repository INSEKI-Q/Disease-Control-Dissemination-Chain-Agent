package com.zhanghanwen.epidemicchain.task.dto;

import java.time.LocalDateTime;

public record NotificationItem(
        Long id,
        String title,
        String content,
        Boolean read,
        LocalDateTime createdAt
) {
}
