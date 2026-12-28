package com.zhanghanwen.epidemicchain.task.dto;

import java.time.LocalDateTime;

/**
 * 模块14 dispatch_verification_task 的 input。
 */
public record DispatchVerificationTaskRequest(
        String suspicionNo,
        String content,
        Long assigneeId,
        LocalDateTime dueDate
) {
}
