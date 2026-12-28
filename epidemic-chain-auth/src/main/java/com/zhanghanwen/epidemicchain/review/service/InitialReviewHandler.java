package com.zhanghanwen.epidemicchain.review.service;

import com.zhanghanwen.epidemicchain.common.exception.ReviewException;
import org.springframework.stereotype.Component;

import java.util.Set;

/**
 * 初审处理器：逐条复核、结构化修改、退回补充。
 *
 * PENDING_REVIEW（或 NEED_MORE_INFO 恢复）时可执行：
 *   CONFIRM / MODIFY -> INITIAL_APPROVED
 *   REJECT           -> REJECTED
 *   MERGE            -> MERGED
 *   NEED_MORE_INFO   -> NEED_MORE_INFO
 */
@Component
public class InitialReviewHandler {

    public static final Set<String> ACTIONS = Set.of(
            "CONFIRM", "MODIFY", "REJECT", "MERGE", "NEED_MORE_INFO"
    );
    private static final Set<String> SOURCE_STATUSES = Set.of("PENDING_REVIEW", "NEED_MORE_INFO");

    public void requireAllowed(String currentStatus, String action) {
        if (action == null || !ACTIONS.contains(action)) {
            throw new ReviewException(ReviewException.INVALID_ACTION_OR_FIELD, "动作或字段错误");
        }
        if (!SOURCE_STATUSES.contains(currentStatus)) {
            throw new ReviewException(ReviewException.STATUS_NOT_ALLOWED, "状态不允许");
        }
        if ("NEED_MORE_INFO".equals(action) && "NEED_MORE_INFO".equals(currentStatus)) {
            throw new ReviewException(ReviewException.STATUS_NOT_ALLOWED, "状态不允许");
        }
    }

    public String nextStatus(String action) {
        return switch (action) {
            case "CONFIRM", "MODIFY" -> "INITIAL_APPROVED";
            case "REJECT" -> "REJECTED";
            case "MERGE" -> "MERGED";
            case "NEED_MORE_INFO" -> "NEED_MORE_INFO";
            default -> throw new ReviewException(
                    ReviewException.INVALID_ACTION_OR_FIELD, "动作或字段错误"
            );
        };
    }
}
