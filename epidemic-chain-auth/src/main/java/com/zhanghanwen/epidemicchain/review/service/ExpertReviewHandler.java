package com.zhanghanwen.epidemicchain.review.service;

import com.zhanghanwen.epidemicchain.common.exception.ReviewException;
import org.springframework.stereotype.Component;

import java.util.Set;

/**
 * 终审审批器：仅在初审通过（INITIAL_APPROVED）后执行。
 *
 *   APPROVE -> EXPERT_APPROVED -> FormalChainWriteService -> CONFIRMED
 *   REJECT  -> REJECTED
 *   RETURN  -> PENDING_REVIEW（退回初审阶段）
 */
@Component
public class ExpertReviewHandler {

    public static final Set<String> ACTIONS = Set.of("APPROVE", "REJECT", "RETURN");

    public void requireAllowed(String currentStatus, String action) {
        if (action == null || !ACTIONS.contains(action)) {
            throw new ReviewException(ReviewException.INVALID_ACTION_OR_FIELD, "动作或字段错误");
        }
        if (!"INITIAL_APPROVED".equals(currentStatus)) {
            throw new ReviewException(ReviewException.STATUS_NOT_ALLOWED, "状态不允许");
        }
    }

    public String nextStatus(String action) {
        return switch (action) {
            case "APPROVE" -> "EXPERT_APPROVED";
            case "REJECT" -> "REJECTED";
            case "RETURN" -> "PENDING_REVIEW";
            default -> throw new ReviewException(
                    ReviewException.INVALID_ACTION_OR_FIELD, "动作或字段错误"
            );
        };
    }
}
