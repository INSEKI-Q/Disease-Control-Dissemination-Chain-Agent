package com.zhanghanwen.epidemicchain.common.exception;

import com.zhanghanwen.epidemicchain.common.api.Result;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

/**
 * 统一异常处理：Controller 不写 try-catch；业务异常、参数异常和未知异常统一转为 Result。
 */
@RestControllerAdvice
public class GlobalExceptionHandler {

    private static final Logger log = LoggerFactory.getLogger(GlobalExceptionHandler.class);

    @ExceptionHandler(BizException.class)
    public ResponseEntity<Result<Void>> handleBizException(BizException exception) {
        int code = exception.getHttpStatus();
        return ResponseEntity.status(code)
                .header("X-Biz-Code", exception.getBusinessCode())
                .body(Result.error(code, exception.getMessage()));
    }

    @ExceptionHandler(MethodArgumentNotValidException.class)
    public ResponseEntity<Result<Void>> handleValidationException(MethodArgumentNotValidException exception) {
        String message = exception.getBindingResult().getFieldErrors().stream()
                .findFirst()
                .map(error -> error.getDefaultMessage() == null ? "参数格式错误" : error.getDefaultMessage())
                .orElse("参数格式错误");
        return ResponseEntity.badRequest()
                .header("X-Biz-Code", "AUTH-4001")
                .body(Result.error(400, message));
    }

    /**
     * @PreAuthorize 抛出的 AccessDeniedException 发生在 Controller 调用处，会先被这里的 Advice 捕获；
     * 需要返回与过滤器阶段一致的 403 Result，而不是交给通用 500 兜底。
     */
    @ExceptionHandler(AccessDeniedException.class)
    public ResponseEntity<Result<Void>> handleAccessDenied(AccessDeniedException exception) {
        return ResponseEntity.status(403)
                .header("X-Biz-Code", AuthException.FORBIDDEN)
                .body(Result.error(403, "无权限"));
    }

    @ExceptionHandler(HttpMessageNotReadableException.class)
    public ResponseEntity<Result<Void>> handleUnreadableBody(HttpMessageNotReadableException exception) {
        return ResponseEntity.badRequest()
                .header("X-Biz-Code", "AUTH-4001")
                .body(Result.error(400, "请求体格式错误"));
    }

    @ExceptionHandler(Exception.class)
    public ResponseEntity<Result<Void>> handleUnexpected(Exception exception) {
        log.error("Unhandled system exception", exception);
        return ResponseEntity.status(500)
                .body(Result.error(500, "系统繁忙，请稍后重试"));
    }
}
