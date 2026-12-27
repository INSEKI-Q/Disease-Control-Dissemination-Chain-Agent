package com.zhanghanwen.epidemicchain.query.dto;

import java.time.LocalDateTime;

/**
 * search 嵌套对象。所有条件可空，服务端仍会叠加当前用户 dataScope。
 */
public record SearchCriteria(
        String keyword,
        String regionCode,
        String caseType,
        String currentStatus,
        String dataStatus,
        LocalDateTime onsetStart,
        LocalDateTime onsetEnd
) {
    public static SearchCriteria empty() {
        return new SearchCriteria(null, null, null, null, null, null, null);
    }
}
