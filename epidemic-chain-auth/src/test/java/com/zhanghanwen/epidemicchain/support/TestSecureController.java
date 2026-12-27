package com.zhanghanwen.epidemicchain.support;

import com.zhanghanwen.epidemicchain.common.api.Result;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * 仅用于测试方法级权限：验证 JWT 过滤器还原的权限码能驱动 @PreAuthorize。
 */
@RestController
@RequestMapping("/test/secure")
public class TestSecureController {

    @GetMapping("/audit")
    @PreAuthorize("hasAuthority('audit:read')")
    public Result<String> audit() {
        return Result.success("audit-ok");
    }

    @GetMapping("/import")
    @PreAuthorize("hasAuthority('data:import')")
    public Result<String> importData() {
        return Result.success("import-ok");
    }

    @GetMapping("/initial")
    @PreAuthorize("hasAuthority('link:initial_review')")
    public Result<String> initialReview() {
        return Result.success("initial-ok");
    }

    @GetMapping("/final")
    @PreAuthorize("hasAuthority('link:final_approve')")
    public Result<String> finalApproval() {
        return Result.success("final-ok");
    }
}
