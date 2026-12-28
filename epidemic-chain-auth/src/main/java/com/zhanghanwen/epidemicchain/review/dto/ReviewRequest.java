package com.zhanghanwen.epidemicchain.review.dto;

import java.util.Map;

/**
 * 模块12 submit_review 的请求。
 *
 * 前端只传本次审核的业务信息，不传用户角色、权限、数据范围；
 * 当前用户及权限由后端从 token / SecurityContext 取得。
 * versionNo 为可选扩展：传了就必须等于当前 candidate_link.version_no。
 */
public record ReviewRequest(
        String candidateNo,
        String stage,
        String action,
        Map<String, Object> modifiedFields,
        String comment,
        Integer versionNo
) {
}
