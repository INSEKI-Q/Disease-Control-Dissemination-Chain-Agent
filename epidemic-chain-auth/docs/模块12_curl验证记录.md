# 模块12 submit_review 本地 curl 验证记录

时间：2026-12-28

环境：`epidemic_chain_test`，Spring Boot 临时监听 `127.0.0.1:18080`，用 `curl.exe` 发请求。验证后已停止临时进程。

准备了一条 `PENDING_REVIEW` 候选（candidate id=58，candidateNo=`CURL-CAND-F00BB6C693`），病例在 330100。

## 请求与响应

### 1. reviewer 登录

```powershell
curl.exe -s -o resp.json -w "%{http_code}" -X POST `
  -H "Content-Type: application/json" `
  --data-binary "@/tmp/login-reviewer.json" `
  http://127.0.0.1:18080/api/auth/login
```

HTTP 200。

### 2. 初审 CONFIRM

```json
{
  "candidateNo": "CURL-CAND-F00BB6C693",
  "stage": "INITIAL",
  "action": "CONFIRM",
  "comment": "curl initial confirm",
  "versionNo": 1
}
```

HTTP 200：

```json
{"code":200,"message":"success","data":{"candidateNo":"CURL-CAND-F00BB6C693","status":"INITIAL_APPROVED","reviewId":113,"confirmedLinkNo":null}}
```

### 3. expert 终审 APPROVE

```json
{
  "candidateNo": "CURL-CAND-F00BB6C693",
  "stage": "EXPERT",
  "action": "APPROVE",
  "modifiedFields": {
    "generation": 2,
    "final_risk_level": "GENERAL",
    "evidence_summary": "curl final approval"
  },
  "comment": "curl expert approve",
  "versionNo": 2
}
```

HTTP 200：

```json
{"code":200,"message":"success","data":{"candidateNo":"CURL-CAND-F00BB6C693","status":"CONFIRMED","reviewId":114,"confirmedLinkNo":22}}
```

### 4. 重复终审确认

同一候选再次 `EXPERT APPROVE` -> HTTP 409，响应体为 `{"code":409,"message":"状态不允许","data":null}`，响应头 `X-Biz-Code: REVIEW-4091`。

### 5. 未登录提交

不携带 Authorization -> HTTP 401（AUTH-4012，由安全过滤器入口返回）。

## 数据库落库核对

```text
confirmed_link:
id=22 link_no=LINK-000058 source_candidate_id=58 status=ACTIVE
final_risk_level=GENERAL generation=2 confirmed_by=3 expert_approved_by=4
evidence_summary=curl final approval

review_record:
113 INITIAL CONFIRM SUCCESS reviewer_id=3
114 EXPERT  APPROVE SUCCESS reviewer_id=4
115 EXPERT  APPROVE FAIL    reviewer_id=4

audit_log:
REVIEW REVIEW_INITIAL_CONFIRM CANDIDATE_LINK 58 SUCCESS
REVIEW REVIEW_EXPERT_APPROVE  CANDIDATE_LINK 58 SUCCESS
REVIEW REVIEW_EXPERT_APPROVE  CANDIDATE_LINK 58 FAIL
```

`confirmed_link.confirmed_by=3` 是初审复核人，`expert_approved_by=4` 是终审专家，`source_candidate_id=58` 的来源候选唯一。

请求体中没有用户/角色/权限字段；当前用户来自 JWT，权限与数据范围由 `PermissionChecker` / `DataScopeService` 在服务端检查。验证后临时 Spring Boot 进程已停止。
