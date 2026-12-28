package com.zhanghanwen.epidemicchain.review.controller;

import com.zhanghanwen.epidemicchain.common.api.Result;
import com.zhanghanwen.epidemicchain.review.dto.ReviewRequest;
import com.zhanghanwen.epidemicchain.review.dto.ReviewResponse;
import com.zhanghanwen.epidemicchain.review.service.ReviewService;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * 模块12：人工复核与审批接口 submit_review。
 *
 * 请求不携带用户、角色、权限或数据范围；ReviewService 从 SecurityContext
 * 取当前用户，用 PermissionChecker/DataScopeService 做服务端鉴权。
 */
@RestController
@RequestMapping("/api/review")
@RequiredArgsConstructor
public class ReviewController {

    private final ReviewService reviewService;

    @PostMapping("/submit")
    public Result<ReviewResponse> submitReview(
            @RequestBody(required = false) ReviewRequest request
    ) {
        return Result.success(reviewService.submitReview(request));
    }
}
