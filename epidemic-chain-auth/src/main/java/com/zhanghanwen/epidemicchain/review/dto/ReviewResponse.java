package com.zhanghanwen.epidemicchain.review.dto;

/**
 * 模块12 submit_review 的返回。
 * confirmedLinkNo 是终审成功后新写入的 confirmed_link.id；其他阶段为 null。
 */
public record ReviewResponse(
        String candidateNo,
        String status,
        Long reviewId,
        Long confirmedLinkNo
) {
}
