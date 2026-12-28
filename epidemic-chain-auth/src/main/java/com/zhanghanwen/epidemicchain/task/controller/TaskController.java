package com.zhanghanwen.epidemicchain.task.controller;

import com.zhanghanwen.epidemicchain.common.api.Result;
import com.zhanghanwen.epidemicchain.task.dto.DispatchVerificationTaskRequest;
import com.zhanghanwen.epidemicchain.task.dto.DispatchVerificationTaskResponse;
import com.zhanghanwen.epidemicchain.task.service.TaskDispatchService;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * 模块14：dispatch_verification_task。
 */
@RestController
@RequestMapping("/api/tasks")
@RequiredArgsConstructor
public class TaskController {

    private final TaskDispatchService taskDispatchService;

    @PostMapping("/dispatch")
    public Result<DispatchVerificationTaskResponse> dispatchVerificationTask(
            @RequestBody(required = false) DispatchVerificationTaskRequest request
    ) {
        return Result.success(taskDispatchService.dispatchVerificationTask(request));
    }
}
