package com.zhanghanwen.epidemicchain.task.controller;

import com.zhanghanwen.epidemicchain.auth.security.SecurityUtils;
import com.zhanghanwen.epidemicchain.common.api.Result;
import com.zhanghanwen.epidemicchain.task.dto.NotificationListResponse;
import com.zhanghanwen.epidemicchain.task.service.NotificationService;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * 模块14：list_notifications。只查询当前登录用户的通知，不需要额外权限码。
 */
@RestController
@RequestMapping("/api/notifications")
@RequiredArgsConstructor
public class NotificationController {

    private final NotificationService notificationService;

    @GetMapping
    public Result<NotificationListResponse> listNotifications(
            @RequestParam(value = "page", defaultValue = "1") int page,
            @RequestParam(value = "size", defaultValue = "20") int size
    ) {
        return Result.success(notificationService.listNotifications(
                SecurityUtils.currentUser(), page, size
        ));
    }
}
