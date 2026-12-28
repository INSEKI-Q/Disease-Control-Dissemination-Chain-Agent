package com.zhanghanwen.epidemicchain.task.dto;

import java.util.List;

public record NotificationListResponse(
        List<NotificationItem> items,
        long total
) {
}
