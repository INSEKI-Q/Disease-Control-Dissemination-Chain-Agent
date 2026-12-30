# 流调传播链智能研判系统——模块1、2、3、12—16：认证权限、数据接入、业务闭环与综合查询

本工程已实现需求分析文档中的 **3.7.1 模块接口设定（1）用户认证与权限模块（2）用户与权限管理模块（3）数据接入与解析模块（12）人工复核与审批模块（13）传播链图谱与报告模块（14）任务派发与通知模块（15）数据持久化与审计模块（16）综合查询模块**，不包含数据校验与预处理、Agent 等其他模块，前端未实现。报告已同步把 `query_case_data` 从模块5移到独立模块16，模块5只保留业务数据维护边界；模块5的维护接口本次未在代码中实现。

## 1. 对照文档实现范围

| 文档要求 | 本项目实现 |
|---|---|
| `login`：username、password → token、userId、username、roleCode、dataScope | `POST /api/auth/login` |
| `logout`：无入参 → logoutSuccess | `POST /api/auth/logout` |
| 登录认证器：账号状态、密码凭据 | `AuthService`、`LoginUserDetailsService`、`BCryptPasswordEncoder`、`JwtService` |
| 权限校验器：角色、接口权限、数据范围 | `JwtAuthenticationFilter`、`@PreAuthorize`、`DataScopeService`、`PermissionChecker` |
| 对应表：sys_user、user_permission、audit_log | `schema.sql` + MyBatis-Plus 实体/Mapper |
| 自定义异常 | `AuthException`、`BizException`、`GlobalExceptionHandler` |
| 兜底动作 | 登录失败不签发 token；注销后旧 token 失效 |

模块2对照：

| 文档要求 | 本项目实现 |
|---|---|
| `create_user`：username、realName、orgCode、initialPassword、roleCode、dataScope → userId、username、status | `POST /api/admin/users` |
| `assign_role`：userId、roleCode、dataScope → userId、roleCode、dataScope | `PUT /api/admin/users/{userId}/role` |
| 管理员权限 | `@PreAuthorize` 分别检查 `user:manage`、`permission:manage` |
| 对应表 | sys_user、user_permission、audit_log |
| 自定义异常 | `UserMgmtException`（USER-4001/4041/4091/4092） |

模块3对照：

| 文档要求 | 本项目实现 |
|---|---|
| `upload_import_file`：file、sourceOrg、diseaseCode、dataDate、requestId → batchNo、totalRows、successRows、errorRows、errorList | `POST /api/import/upload`（multipart/form-data） |
| `get_import_batch`：batchNo → batchNo、status、totalRows、successRows、errorRows、errorList | `GET /api/import/batches/{batchNo}` |
| Excel 模板解析器 | `ExcelTemplateParser`（Apache POI），支持 xlsx，也支持多 sheet |
| 文档解析器 | `DocumentParser`（Word 用 POI XWPF、PDF 用 PDFBox、TXT） |
| 对应表 | import_batch、source_file |
| 自定义异常 | `ImportException`（IMPORT-4001/4002/4003/4041/4091/5001） |

模块16对照：

| 文档要求 | 本项目实现 |
|---|---|
| 独立综合查询模块：`query_case_data`、SearchRequest/SearchResponse | `POST /api/query/cases/search`（JSON） |
| 只读、权限、数据范围、脱敏 | `QueryService`、`DataScopeService`；接口需要 `query:read` 权限 |
| 聚合事实数据、来源文件、候选链、主链 | 返回 `sourceFiles`、`candidateLinks`、`confirmedLinks`，候选链与正式主链分开 |
| 对应表（只读） | person、case_report、source_file、candidate_link、confirmed_link、import_batch |
| 自定义异常 | `QueryException`（QUERY-4001、QUERY-5001）；未登录/无权限沿用 AuthException |

模块12对照：

| 文档要求 | 本项目实现 |
|---|---|
| `submit_review`：candidateNo、stage、action、modifiedFields、comment → candidateNo、status、reviewId、confirmedLinkNo | `POST /api/review/submit`（JSON） |
| 初审处理器：INITIAL 的 CONFIRM/MODIFY/REJECT/MERGE/NEED_MORE_INFO | `InitialReviewHandler` + `ReviewService` 状态机 |
| 终审审批器：EXPERT 的 APPROVE/REJECT/RETURN | `ExpertReviewHandler` + `FormalChainWriteService` |
| 权限、数据范围 | 现有 `PermissionChecker`（`link:initial_review` / `link:final_approve`）、`DataScopeService`；不信任前端权限 JSON |
| 对应表 | `candidate_link`、`review_record`、`confirmed_link`；`audit_log` 追加审计 |
| 自定义异常 | `ReviewException`（REVIEW-4001/4041/4091/5001）；未登录/无权限沿用 AuthException |

模块13—15对照：

| 文档模块 | 接口/实现 | 对应表 |
|---|---|---|
| 13 图谱与报告 | `POST /api/graph/chains/query`（alias `/api/graph/query`）；`POST /api/reports/export` | candidate_link、confirmed_link、report_record、review_record、venue、exposure_event |
| 14 任务派发与通知 | `POST /api/tasks/dispatch`；`GET /api/notifications?page=&size=` | suspicion_item、verification_task、task_notification（实现补表） |
| 15 持久化与审计 | `POST /api/audit/logs/query`；`POST /api/audit/logs` | audit_log、audit_event（幂等索引补表）、report_record、source_file |

模块13—15的详细字段、权限、异常码、序列化约定见 [docs/模块13-15实现说明.md](docs/模块13-15实现说明.md)，本轮 curl 实测摘要见 [docs/模块13-15_curl验证记录.md](docs/模块13-15_curl验证记录.md)。

## 2. 技术栈

- Java 17（本机使用 JDK 21 运行）
- Spring Boot 3.3.5
- Spring Security 6
- MyBatis-Plus 3.5.5 + MySQL 8.0
- Spring Web / Bean Validation
- JWT HS256（项目内 `JwtService` 实现，不依赖外部 JWT 库）
- Apache POI 5.2.5（xlsx、docx）、PDFBox 2.0.24（可复制文字 PDF）
- JUnit 5/6 + MockMvc + AssertJ + Mockito
- Maven

## 3. 目录

```text
src/main/java/com/zhanghanwen/epidemicchain/
├── EpidemicChainAuthApplication.java
├── common/api/Result.java                      统一返回 Result{code,message,data}
├── common/PasswordPolicy.java                  密码格式规则
├── common/exception/                            BizException、AuthException、全局异常处理
├── config/SecurityConfig.java                   Spring Security、CORS、过滤器链
├── config/JwtProperties.java                    JWT 配置
├── config/ClockConfig.java                      JWT 测试可注入的时钟
├── auth/
    ├── controller/AuthController.java           login、logout
    ├── service/AuthService.java                 登录/退出编排
    ├── service/LoginUserDetailsService.java     读取 sys_user、user_permission
    ├── service/AuditService.java                写 audit_log
    ├── service/DataScopeService.java            数据范围解析与访问判断
    ├── service/PermissionChecker.java           编程式权限校验入口
    ├── security/JwtService.java                 HS256 JWT 签发与校验
    ├── security/JwtAuthenticationFilter.java    每请求验签、黑名单、账号状态、权限还原
    ├── security/TokenBlacklistService.java      单机内存注销黑名单
    ├── security/RestAuthenticationEntryPoint.java
    ├── security/RestAccessDeniedHandler.java
    ├── entity/SysUser.java
    ├── entity/UserPermission.java
    ├── entity/AuditLog.java
    └── mapper/*.java                             MyBatis-Plus Mapper
├── usermgmt/
    ├── controller/UserManagementController.java  create_user、assign_role
    ├── service/UserManagementService.java        管理员建号、授权编排
    ├── service/RoleDefinition.java               五类角色的默认权限映射
    └── dto/*.java                                CreateUser/AssignRole 请求和返回
├── importing/
    ├── controller/ImportController.java          upload_import_file、get_import_batch
    ├── service/ImportService.java                解析、批次、归档、幂等、审计
    ├── service/ImportStorageService.java          原始文件/解析 sidecar/错误报告存储
    ├── parser/ImportFileParser.java               按扩展名选择解析器
    ├── parser/ImportTemplate.java                 七类输入模板与字段别名
    ├── parser/ExcelTemplateParser.java            Excel 模板解析器
    ├── parser/CsvTemplateParser.java              CSV 模板解析器
    ├── parser/DocumentParser.java                 Word/PDF/TXT 文本解析器
    ├── entity/ImportBatch.java
    ├── entity/SourceFile.java
    └── mapper/*.java                             MyBatis-Plus Mapper
├── query/
    ├── controller/QueryController.java           query_case_data（POST JSON）
    ├── service/QueryService.java                 只读聚合、数据范围、分页、排序
    ├── dto/SearchRequest.java                    search/page/size/sort/includeHistory
    ├── dto/SearchResponse.java                   SearchResponse
    ├── dto/CaseSearchRecord.java                 病例摘要 + sourceFiles + 两类链路
    ├── entity/                                   Person、CaseReport、CandidateLink、ConfirmedLink
    └── mapper/*.java                             MyBatis-Plus Mapper（只读使用）
├── review/
    ├── controller/ReviewController.java          submit_review（POST JSON）
    ├── service/ReviewService.java                @Transactional 审核编排、权限/状态/字段/并发
    ├── service/InitialReviewHandler.java         初审处理器状态机
    ├── service/ExpertReviewHandler.java          终审审批器状态机
    ├── service/ReviewFieldValidator.java         字段白名单、枚举/时间/引用纯校验
    ├── service/FormalChainWriteService.java      终审后正式写入 confirmed_link
    ├── service/ReviewAuditService.java           review_record + audit_log
    ├── service/ReviewSnapshots.java              审核前后快照
    ├── entity/ReviewRecord、Venue、ExposureEvent
    ├── mapper/*.java                             MyBatis-Plus Mapper
    └── dto/ReviewRequest.java、ReviewResponse.java
├── graph/
    ├── controller/ChainGraphController.java      query_chain_graph
    ├── service/ChainGraphService.java            图谱节点/边、筛选、证据与审核记录联动
    └── dto/ChainGraphQueryRequest.java、ChainGraphResponse.java
├── report/
    ├── controller/ReportController.java           export_report
    ├── service/ReportService.java                 病例/批次/链/总览报告、数据范围、report_record
    ├── service/ReportFileRenderer.java            WORD/PDF/EXCEL 真实文件生成（POI/PDFBox）
    ├── service/ReportGenerationLock.java          REPORT-4091 生成中互斥
    ├── entity/ReportRecord.java
    ├── mapper/ReportRecordMapper.java
    └── dto/ReportExportRequest.java、ReportExportResponse.java
├── task/
    ├── controller/TaskController.java             dispatch_verification_task
    ├── controller/NotificationController.java     list_notifications
    ├── service/TaskDispatchService.java           任务分配器
    ├── service/NotificationService.java           通知处理器、超时提醒
    ├── entity/SuspicionItem、VerificationTask、TaskNotification
    ├── mapper/*.java
    └── dto/*.java
└── audit/
    ├── controller/AuditController.java            query_audit_logs、append_audit_log
    ├── service/AuditLogService.java               审计查询、追加、事件幂等
    ├── entity/AuditEvent.java
    ├── mapper/AuditEventMapper.java
    └── dto/AuditLogQueryRequest、AuditLogRecord、AuditAppendRequest 等
```

## 4. 数据库

- 开发库：`epidemic_chain`
- 测试库：`epidemic_chain_test`
- 启动时通过 `spring.sql.init` 自动执行 [schema.sql](src/main/resources/schema.sql) 和 [data.sql](src/main/resources/data.sql)。
- 使用文档表4-1 `sys_user`、表4-2 `user_permission`、表4-12 `audit_log`，字段按文档；默认补充 `id`、`created_at`，可更新表补充 `updated_at`。
- 模块3新增文档表4-3 `import_batch` 和表4-13 中 `source_file`，字段按文档表格；`source_file.sha256` 唯一索引用于重复导入判断。
- 为实现模块16的只读查询，按文档表4-4、4-5、4-9、4-11 新增 `person`、`case_report`、`candidate_link`、`confirmed_link` 表；查询模块只读这些表，不修改任何业务数据或链路状态。
- 模块12新增文档表4-10 `review_record`，并新增引用校验用的 `venue`、`exposure_event` 表；`review_record.result` 是扩展字段（SUCCESS/FAIL），用于记录失败审核尝试。`review_record.reviewer_id` 指向 `sys_user`。
- 模块13新增 `report_record`（文档字段 + `target_no`、`format`）；模块14新增 `suspicion_item`、`verification_task`，并为 `list_notifications` 增加实现补表 `task_notification`；模块15新增 `audit_event` 幂等索引表（event_id/event_type/audit_id），不改已有 `audit_log` 字段。
- 报告导出文件放在 `app.report.storage-root`（默认 `./data/reports`；测试为 `./target/test-reports`）。
- `audit_log` 只追加，不提供更新或删除接口。
- MySQL 连接默认值见 [application.yml](src/main/resources/application.yml)：`root / hanwen20060212`，可用 `MYSQL_USERNAME`、`MYSQL_PASSWORD` 环境变量覆盖。

## 5. 启动

MySQL80 服务启动后，在项目根目录执行：

```powershell
mvn spring-boot:run
```

或者使用已构建的 jar：

```powershell
java -jar target/epidemic-chain-auth-1.0.0.jar
```

服务地址：`http://127.0.0.1:8080`。

## 6. 演示账号

以下账号、姓名、机构均为课程演示用合成数据；没有真实疾控数据。

| 用户名 | 密码 | 角色 | data_scope | 状态 |
|---|---|---|---|---|
| admin | Admin@12345 | 系统管理员 | 全部 | ACTIVE |
| data_admin | Data@12345 | 数据管理员 | CDC3301（本机构） | ACTIVE |
| reviewer | Review@12345 | 研判复核人员 | 330100（本辖区） | ACTIVE |
| expert | Expert@12345 | 专家/科室负责人 | 330100（本辖区） | ACTIVE |
| auditor | Audit@12345 | 审计人员 | 全部 | ACTIVE |
| disabled_user | Disabled@12345 | 研判复核人员 | 330100 | DISABLED |
| locked_user | Locked@12345 | 专家/科室负责人 | 330100 | LOCKED |

## 7. 接口

### 7.1 登录

`POST /api/auth/login`

```json
{"username":"reviewer","password":"Review@12345"}
```

成功返回：

```json
{
  "code": 200,
  "message": "success",
  "data": {
    "token": "eyJ...",
    "userId": 3,
    "username": "reviewer",
    "roleCode": "研判复核人员",
    "dataScope": "330100"
  }
}
```

失败示例：

- 密码格式错误：HTTP 400，`{"code":400,"message":"密码格式错误"}`，响应头 `X-Biz-Code: AUTH-4001`
- 用户名或密码错误：HTTP 401，`{"code":401,"message":"用户名或密码错误"}`，响应头 `X-Biz-Code: AUTH-4011`
- 未知用户、错误密码、DISABLED、LOCKED 都返回相同的 401 提示，不泄露账号是否存在。

### 7.2 退出

`POST /api/auth/logout`，请求头：

```text
Authorization: Bearer <登录返回的 token>
```

成功返回：

```json
{"code":200,"message":"success","data":{"logoutSuccess":true}}
```

旧 token 再次访问任何受保护接口返回 HTTP 401，`{"code":401,"message":"未登录或登录已失效"}`，`X-Biz-Code: AUTH-4012`。

### 7.3 后续模块使用权限/数据范围

其他模块的接口可以这样写：

```java
@PreAuthorize("hasAuthority('audit:read')")
```

也可以注入 `PermissionChecker` 做编程式判断；数据查询前使用 `DataScopeService` 的 `resolve`、`currentScope`、`canAccess`，不要依赖前端。

### 7.4 创建用户 create_user

`POST /api/admin/users`，需要系统管理员权限（`user:manage`）。

```json
{
  "username": "new_reviewer",
  "realName": "测试复核员",
  "orgCode": "CDC3301",
  "initialPassword": "InitPass@12345",
  "roleCode": "研判复核人员",
  "dataScope": "330100"
}
```

成功返回：

```json
{"code":200,"message":"success","data":{"userId":8,"username":"new_reviewer","status":"ACTIVE"}}
```

同时写入：

- `sys_user`：密码保存 BCrypt 哈希，不保存明文；
- `user_permission`：按 `roleCode` 写入该角色的默认 permission_code，`granted_by` 为当前管理员；
- `audit_log`：`module=USER_MGMT`、`action=CREATE_USER`。

失败：

- 参数或初始密码格式错误：HTTP 400，`USER-4001`
- 用户名已存在：HTTP 409，`USER-4091`
- 未登录：HTTP 401，`AUTH-4012`；无管理员权限：HTTP 403，`AUTH-4031`

### 7.5 分配角色 assign_role

`PUT /api/admin/users/{userId}/role`，需要系统管理员权限（`permission:manage`）。

```json
{"roleCode":"专家/科室负责人","dataScope":"330100"}
```

成功返回：

```json
{"code":200,"message":"success","data":{"userId":8,"roleCode":"专家/科室负责人","dataScope":"330100"}}
```

该接口在一个事务内替换用户的 `user_permission` 行，并写 `audit_log(module=USER_MGMT, action=ASSIGN_ROLE)`。失败回滚时原角色和数据范围不变。

失败：

- 用户不存在：HTTP 404，`USER-4041`
- 用户状态为 DISABLED/LOCKED：HTTP 409，`USER-4092`
- 参数错误：HTTP 400，`USER-4001`
- 未登录 401、无权限 403：同模块1

角色与默认权限映射（由文档五类角色推出）：

| roleCode | permission_code |
|---|---|
| 系统管理员 | user:manage、permission:manage、audit:read、query:read |
| 数据管理员 | data:import、query:read、audit:read |
| 研判复核人员 | link:initial_review、query:read |
| 专家/科室负责人 | link:final_approve、query:read |
| 审计人员 | audit:read、query:read |

`query:read` 是模块16引入的只读权限码；`audit:read` 让数据管理员可以查看任务操作留痕。已有种子账号的权限行由 `data.sql` 补齐，`create_user`/`assign_role` 也会按角色写入。

`GET /api/admin/users/overview`，需要 `user:manage` 或 `permission:manage`：返回 `users[]{id,username,realName,orgCode,regionCode,status,lastLoginAt,createdAt,roleCodes,permissions,dataScopes}` 与 `roles[]{roleCode,permissions,userCount}`，不返回密码哈希、手机号密文或 token。供管理系统左侧导航中的“用户管理/权限管理”展示全部人员及实际授权。

### 7.6 上传并解析 upload_import_file

`POST /api/import/upload`，`multipart/form-data`，需要数据管理员的 `data:import` 权限。

表单字段：

| 字段 | 说明 |
|---|---|
| file | 上传文件（xlsx、csv、docx、txt、可复制文字 pdf） |
| sourceOrg | 来源机构 |
| diseaseCode | 病种代码 |
| dataDate | 资料日期，格式 yyyy-MM-dd |
| requestId | 请求幂等号 |

成功返回：

```json
{
  "code": 200,
  "message": "success",
  "data": {
    "batchNo": "IB-2-1A2B3C4D5E6F7A8B9C0D",
    "totalRows": 3,
    "successRows": 3,
    "errorRows": 0,
    "errorList": []
  }
}
```

解析与归档行为：

- **xlsx**：按七类输入模板解析；sheet 名支持“人员表、病例表、场所表、活动轨迹表、密切接触记录表、采样检测结果表、流调笔录表”等别名，也支持按表头自动识别。一个工作簿可含多个数据 sheet。表头支持文档中的英文字段名和中文名称。
- **csv**：按表头识别七类模板之一，支持 BOM、逗号、双引号转义、引号内换行。
- **docx/pdf/txt**：作为文档文本解析，提取带 `paragraphNo`/`pageNo` 的文本块（不按表格模板映射）。
- 模板字段来自文档 3.5 的“输入文件多模块数据字典”（人员、病例、场所、轨迹、密接、检测、笔录）。
- 解析完成后写入 `import_batch`（status=PARSED、file_count=1）和 `source_file`；原始文件保存到 `app.import.storage-root/source/...`，设为只读；解析结果写入 `parsed/<batchNo>.json`，错误明细写入 `error/<batchNo>.json`（error_file_path）。
- **不写任何业务事实表，不调用 Agent，不做模块4的业务规则清洗/校验。**
- 同一用户 + 同一 requestId 重试：返回原批次结果，不重复建档；同一文件（sha256 相同）换 requestId 再传：返回 `IMPORT-4091`。

失败：

- `IMPORT-4001 文件为空`
- `IMPORT-4002 文件格式错误`（扩展名不支持、损坏的 xlsx、PDF/Word 解析失败等）
- `IMPORT-4003 缺少必填列`（模板表头缺少文档规定字段）
- `IMPORT-4091 重复导入`
- `IMPORT-5001 导入失败`
- 未登录 401、无 `data:import` 权限 403

### 7.7 查询导入批次 get_import_batch

`GET /api/import/batches/{batchNo}`，需要 `data:import` 权限。

成功返回：

```json
{
  "code": 200,
  "message": "success",
  "data": {
    "batchNo": "IB-2-...",
    "status": "PARSED",
    "totalRows": 3,
    "successRows": 3,
    "errorRows": 0,
    "errorList": []
  }
}
```

批次不存在返回 404 `IMPORT-4041`；不返回其他批次数据；查询用 SLF4J 记录 operatorId 和 batchNo。

### 7.8 综合查询 query_case_data

`POST /api/query/cases/search`，`Content-Type: application/json`，需要 `query:read` 权限；这是独立的只读综合查询模块。

请求体对应 `SearchRequest`，示例：

```json
{
  "search": {
    "keyword": "C2026001",
    "regionCode": "320100"
  },
  "page": 1,
  "size": 20,
  "sortBy": "caseNo",
  "sortOrder": "ASC",
  "includeHistory": false
}
```

`search` 支持：`keyword`（匹配 case_no/person_code）、`regionCode`、`caseType`、`currentStatus`、`dataStatus`、`onsetStart`、`onsetEnd`。`page` 默认 1，`size` 默认 20 且最大 100；`sortBy` 支持 `caseNo`、`onsetAt`、`consultAt`、`diagnosisAt`、`reportAt`、`createdAt`；`sortOrder` 支持 ASC/DESC。`includeHistory=true` 时 `confirmedLinks` 会返回非 ACTIVE 历史版本，默认只返回 ACTIVE 正式链。

成功返回 `Result<SearchResponse>`：

```json
{
  "code": 200,
  "data": {
    "records": [
      {
        "caseId": 1,
        "caseNo": "C2026001",
        "personCode": "P2026001",
        "caseType": "CONFIRMED",
        "currentStatus": "UNDER_TREATMENT",
        "regionCode": "320100",
        "dataStatus": "VERIFIED",
        "sourceFiles": [
          {"fileId": 1, "sourceType": "XLSX", "originalName": "病例数据.xlsx", "sha256": "...", "parseStatus": "PARSED"}
        ],
        "candidateLinks": [
          {"candidateNo": "CAN001", "sourceCaseNo": "C2026000", "targetCaseNo": "C2026001",
           "relationType": "PERSON_TO_PERSON", "riskLevel": "HIGH", "status": "PENDING_REVIEW", "versionNo": 1}
        ],
        "confirmedLinks": [
          {"linkNo": "LINK001", "sourceCaseNo": "C2026000", "targetCaseNo": "C2026001",
           "relationType": "PERSON_TO_PERSON", "generation": 1, "finalRiskLevel": "HIGH",
           "status": "ACTIVE", "versionNo": 1}
        ]
      }
    ],
    "total": 1,
    "page": 1,
    "size": 20
  }
}
```

响应特性：

- 每条 `CaseSearchRecord` 同时返回事实摘要、`sourceFiles`、`candidateLinks`、`confirmedLinks`；候选链与正式主链是两个独立数组，不会把候选当主链。
- 不返回人员姓名、证件号、手机号和住址等敏感字段；只返回 `personCode` 等业务编号。
- `dataScope` 在服务端强制叠加：ALL 全部、REGION 按 case_report.region_code、ORG 按来源导入批次上传人的 sys_user.org_code；显式筛选只能在可视范围中收窄，不能越权。
- 只读事务；查询不修改病例、候选链、主链或任何状态。默认正式链只回 ACTIVE，`includeHistory=true` 可查看历史版本。

失败：

- 参数错误：HTTP 400，`QUERY-4001`
- 查询执行失败：HTTP 500，`QUERY-5001`
- 未登录 401 `AUTH-4012`；无 `query:read` 权限 403 `AUTH-4031`

### 7.9 人工复核与审批 submit_review

`POST /api/review/submit`，`Content-Type: application/json`；只要求已登录，具体阶段权限由 `ReviewService` 根据 stage 动态检查：

- `stage=INITIAL` 需要 `link:initial_review`
- `stage=EXPERT` 需要 `link:final_approve`

请求示例（不传角色、权限、dataScope）：

```json
{
  "candidateNo": "CAND-20261227-0001",
  "stage": "INITIAL",
  "action": "MODIFY",
  "modifiedFields": {
    "risk_level": "GENERAL"
  },
  "comment": "轨迹时间有重叠，但证据尚不充分",
  "versionNo": 1
}
```

成功返回 `Result<ReviewResponse>`：

```json
{
  "code": 200,
  "message": "success",
  "data": {
    "candidateNo": "CAND-20261227-0001",
    "status": "INITIAL_APPROVED",
    "reviewId": 101,
    "confirmedLinkNo": null
  }
}
```

状态机摘要：

- INITIAL：CONFIRM/MODIFY -> INITIAL_APPROVED；REJECT -> REJECTED；MERGE -> MERGED；NEED_MORE_INFO -> NEED_MORE_INFO
- EXPERT（仅 INITIAL_APPROVED 可审）：APPROVE -> EXPERT_APPROVED -> CONFIRMED；REJECT -> REJECTED；RETURN -> PENDING_REVIEW
- 终审 APPROVE 后由 `FormalChainWriteService` 写入 `confirmed_link`，返回的 `confirmedLinkNo` 是 `confirmed_link.id`（long）；不会把 Agent 的 `confirmed_links` 建议当正式链。
- 高风险链路的初审人与终审人必须不同；`modifiedFields` 按阶段/动作白名单严格限制，字段枚举、时间顺序、venue、exposure_event、来源/目标病例引用均校验。
- 版本先到先用：可选 `versionNo` 或服务端 `id+version_no+status` 乐观更新，冲突/旧状态返回 `REVIEW-4091`。
- 完整说明和字段白名单见 [docs/模块12_人工复核与审批实现说明.md](docs/模块12_人工复核与审批实现说明.md)。
- 本地 curl 实测（初审 200 -> 终审 200 -> 重复确认 409，数据库 review_record/audit_log 均落库）见 [docs/模块12_curl验证记录.md](docs/模块12_curl验证记录.md)。

失败码：参数/动作/字段 `400 REVIEW-4001`；候选不存在 `404 REVIEW-4041`；状态/版本冲突 `409 REVIEW-4091`；保存失败 `500 REVIEW-5001`；未登录 `401 AUTH-4012`；无阶段权限或数据范围外 `403 AUTH-4031`。失败审核尝试保留 `audit_log(result=FAIL)`，已读到候选时也保留 `review_record(result=FAIL)`。

### 7.10 传播链图谱 query_chain_graph

`POST /api/graph/chains/query`（别名 `/api/graph/query`），需要 `query:read`。请求字段全可空：`caseNo`、`generation`、`startTime`、`endTime`、`venueCode`、`riskLevel`。返回 `nodes[]`、`edges[]`：

- 节点 id 为 `CASE:<caseNo>`；候选边 `edgeType=CANDIDATE,lineStyle=DASHED`，正式边 `edgeType=CONFIRMED,lineStyle=SOLID`（只取 confirmed_link ACTIVE）。
- 候选边排除 `CONFIRMED/REJECTED/MERGED` 的候选链和两端不可见的边；候选边带 evidenceRefs、ruleHits、counterEvidence、modelReason、reviewRecords；正式边带 evidenceSummary。
- `caseNo` 找该病例及其直接相连边；`generation` 候选用 suggestedGeneration、正式用 generation；时间按暴露窗口重叠；venueCode 走 venue 表；riskLevel 限定 HIGH/GENERAL/SUSPECTED_COINCIDENCE/UNKNOWN。
- 数据范围与模块16一致；无结果、caseNo 不在范围 -> 200 空 nodes/edges 并记告警。参数错误 `GRAPH-4001`；查询失败 `GRAPH-5001`；无权限 AUTH-4031。

### 7.11 报告导出 export_report

`POST /api/reports/export`，需要 `query:read`。请求 `{"reportType":"CASE_REPORT","targetNo":"C2026001","format":"WORD"}`。

- reportType：`CASE/CASE_REPORT`、`BATCH/BATCH_REPORT`、`CHAIN/CHAIN_REPORT`、`OVERVIEW/OVERVIEW_REPORT/SUMMARY/SUMMARY_REPORT`；format：WORD/PDF/EXCEL。
- 返回 `Result{reportNo,filePath,status:"GENERATED"}`，真实写 docx/pdf/xlsx 到 `app.report.storage-root`；写 report_record、写 module=REPORT action=EXPORT_REPORT 审计。
- 同一 reportType+targetNo+format 正在生成 -> 409 `REPORT-4091`；参数错误 `REPORT-4001`；目标不存在 `REPORT-4041`；数据范围不覆盖 `AUTH-4031`；失败 `REPORT-5001` 并清理半成品文件。
- 报告内容分表展示病例、候选链、ACTIVE 正式链、复核记录、来源文件；正式报告的 `approved_by` 留空等待后续审批流程，本接口不伪造正式报告审批。

### 7.12 任务派发与通知

`POST /api/tasks/dispatch` 需要 `link:initial_review` 或 `link:final_approve`：

```json
{"suspicionNo":"SUS-001","content":"请核实...","assigneeId":4,"dueDate":"2099-01-01T12:00:00"}
```

成功返回 `{taskNo,status:"PENDING"}`；同 suspicion 重复派发 `TASK-4091`；疑点不存在 `TASK-4041`；参数/负责人无效 `TASK-4001`；失败 `TASK-5001`；数据范围外 `AUTH-4031`。派发同一事务写 verification_task、task_notification、audit_log，并把 suspicion_item.status 置 VERIFICATION_PENDING。

`GET /api/notifications?page=1&size=20` 只要求已登录，固定查当前用户；返回 `items[]{id,title,content,read,createdAt}`、`total`。查询前会把当前用户到期未完成任务置 OVERDUE 并生成一次 `TASK_OVERDUE` 通知；非法 page/size `TASK-4001`，查询失败 `TASK-5002`。通知表 `task_notification` 是实现补表，当前无标记已读接口，read 初始 false。

### 7.13 审计日志

`POST /api/audit/logs/query`，需要 `audit:read`：请求 `userId/module/startTime/endTime/page/size`；返回 `records[]{id,userId,username,eventId,eventType,module,action,objectType,objectId,beforeJson,afterJson,result,createdAt}` 与 `total`。

`POST /api/audit/logs`：追加当前登录用户的审计（`operatorId` 必须等于当前用户 id）；字段 `eventId(可空)/eventType/module/action/objectType/objectId/beforeJson/afterJson/operatorId/result`；返回 `{auditId}`。`eventId` 非空按 `audit_event.event_id` 幂等，重复提交返回已有 auditId。字段不完整/非法 `AUDIT-4002`，写入失败 `AUDIT-5002`；查询参数错误 `AUDIT-4001`，查询失败 `AUDIT-5001`；无权限 `AUTH-4031`。

前端任务工作区的 `POST /api/workbench/tasks` 会在同一事务内比较修改前/后任务 JSON，写入 `module=TASK` 审计（`TASK_CREATE`、`TASK_PUSH_FINAL_REVIEW`、`TASK_FINAL_APPROVED`、`TASK_RERUN_AI_INFERENCE`、`TASK_DISPOSITION_COMPLETED`、`TASK_UPDATE_WARNING_SIGNAL`、`TASK_COMPLETION`、`TASK_UPDATE_CONTACT_FOLLOW_UP` 等），并在 afterJson 中保留 changedFields、来源/请求、版本号和被修改字段的前后值（大对象会截断）；任务文件上传/删除分别写 `TASK_ADD_FILE` / `TASK_DELETE_FILE`。`GET /api/workbench/tasks` 会为每个任务附带数据库 `updatedAt`（`yyyy-MM-ddTHH:mm:ss`），供前端按更新时间排序。

任务文件预览与数据集：`GET /api/workbench/tasks/{taskId}/dataset` 只读取当前任务在 `workbench_task_file` 中的文件，使用 `ImportFileParser` 解析后返回 `files[]{id,name,kind,label,sizeBytes,preview,datasets,documents}` 和 `warnings[]`。CSV/XLSX 的 `preview.type=table`（含 `sheets`），PDF/DOCX 返回正文 `blocks`；`datasets[].dataType` 为 person / case / venue / track / contact / lab，`datasets[].rows` 是对象数组，供前端生成 Agent 输入。接口校验任务归属：admin/data_admin 可读取全部任务，普通用户只能读取 `assignedTo` 为当前用户的任务，未分配任务返回 403。任务文件上传/删除除原 `data:import`、初审、终审权限外，也允许 admin / data_admin；上传的 `WF-*` 文件内容与任务 JSON 文件清单一并保存。

前端统计分析中的预警规则参数、演示人口基数配置通过 `POST /api/audit/logs` 以当前登录用户追加 `ALERT_RULE_SETTINGS_UPDATE`、`POPULATION_BASE_UPDATE` 审计；病例报告列表导出记录 `CASE_REPORT_EXPORT`。

## 8. 认证与权限处理

1. `login` 先在 `AuthService` 校验密码格式，再交给 `AuthenticationManager`。
2. `LoginUserDetailsService` 按 username 查 `sys_user` 和 ACTIVE 的 `user_permission`，构造 `LoginUser`。
3. Spring Security 的 `DaoAuthenticationProvider` 检查账号状态并使用 BCrypt 比对密码。
4. 成功后生成 JWT（sub、username、jti、iat、exp），更新 `last_login_at`，写 `audit_log`。
5. 后续请求由 `JwtAuthenticationFilter` 校验签名、过期、黑名单，再重新读取用户状态和权限；因此账号停用或权限修改后旧 token 不能继续使用旧权限。
6. `@PreAuthorize` 根据 `permission_code` 的 `GrantedAuthority` 做接口权限检查。
7. `logout` 把 `jti` 写入黑名单，清除当前 SecurityContext，并写审计日志。
8. 未登录由 `RestAuthenticationEntryPoint` 返回 401；无权限由 `RestAccessDeniedHandler` 或全局异常处理返回 403。

## 9. 数据范围约定

`user_permission.data_scope` 按文档允许“机构编码、辖区编码或全部”：

- `全部` 或 `ALL`：全部范围
- 等于当前用户 `org_code`：本机构范围
- 等于当前用户 `region_code`：本辖区范围
- 也支持 `ORG:机构编码`、`REGION:辖区编码` 的显式写法
- 其他值：拒绝访问

示例：`data_admin` 的 `data_scope=CDC3301` 解析为 ORG；`reviewer` 的 `330100` 解析为 REGION；`admin` 的“全部”解析为 ALL。

## 10. 测试

```powershell
mvn test
```

本机已执行通过 **48 个测试**，覆盖：

- 正确登录、登录响应字段
- 密码格式错误、错误密码、未知用户
- DISABLED、LOCKED 账号
- 未登录、坏 token、签名篡改 token
- 注销后旧 token 失效
- `@PreAuthorize` 权限码检查
- 账号状态变更使旧 token 失效
- JWT 签发、验签、过期
- 数据范围 ALL/ORG/REGION/NONE 判断
- 模块2：管理员创建用户及权限写入、初始密码哈希、新建用户登录
- 模块2：参数错误、用户名重复、无管理员权限
- 模块2：分配角色、权限替换、旧 token 立即按新权限生效
- 模块2：用户不存在、用户状态冲突、非法角色不修改原授权
- 模块3：xlsx 多 sheet 解析、中文/英文字段映射、导入批次与 source_file 归档
- 模块3：CSV、Word、PDF 解析与错误明细
- 模块3：文件为空、格式错误、缺列、非法扩展名
- 模块3：requestId 幂等、同文件换 requestId 的重复导入
- 模块3：上传/查询的 data:import 权限、批次不存在
- 模块16：按 search JSON 分页/排序/条件查询、来源文件、候选链与正式主链分别返回
- 模块16：ALL/REGION/ORG 数据范围、跨辖区请求不越权、`includeHistory`
- 模块16：参数校验、未登录、缺少 query:read 的 403、查询不写事实表/链路表
- 模块12：初审 CONFIRM/MODIFY/REJECT/MERGE/NEED_MORE_INFO、终审 APPROVE/REJECT/RETURN
- 模块12：REVIEW-4001/4041/4091、服务端权限和数据范围、高风险初审/终审分离
- 模块12：字段白名单、枚举/时间/引用校验、失败审核记录、乐观版本冲突
- 模块12：终审通过后同事务写 confirmed_link、review_record、audit_log，重复确认被拒绝
- 模块13：图谱节点/候选虚线与正式实线、caseNo/generation/时间/场所/风险筛选、数据范围、GRAPH-4001
- 模块13：WORD/PDF/EXCEL 真实文件、report_record、导出审计、REPORT-4001/4041/4091
- 模块14：疑点派发任务、重复任务、权限与数据范围、通知查询、超时提醒、TASK-4001/4041/4091
- 模块15：审计追加幂等、eventId/eventType、module/userId/时间过滤、AUDIT-4001/4002、audit:read

测试使用 `epidemic_chain_test` 数据库，不影响开发库 `epidemic_chain`。

## 11. 当前实现的设计取舍

1. 文档 `login` 只返回单个 `roleCode`、`dataScope`，但 `user_permission` 表允许多行。本项目按 `id` 升序取第一条 ACTIVE 权限的角色作为 `roleCode`；`dataScope` 若存在“全部”则返回“全部”，否则返回第一条有效范围。若以后允许一人多角色，建议把返回字段改为数组或明确“主角色”，属于待确认项。
2. 注销黑名单使用单机内存 `ConcurrentHashMap`，符合文档“本机或校内单机演示、不做高可用和分布式部署”的范围；进程重启会丢失黑名单，但 JWT 仍有过期时间。正式部署应改用 Redis 或 token_version。
3. JWT 使用项目内 HS256 实现（HMAC-SHA256 + Base64URL），没有引入额外 JWT 依赖；签名密钥可通过 `JWT_SECRET` 覆盖。
4. 密码格式规则（8—64 位，至少一个字母和一个数字）文档未细化，本项目作为课程实现约定写入 `AuthService`，后续可以改成配置。
5. `audit_log` 登录成功记录与登录业务处于同一事务；失败记录使用 `REQUIRES_NEW`，避免登录异常回滚把失败审计也回滚。
6. 模块 1 不包含用户创建、角色分配、密码重置和前端页面；这些属于模块 2 或后续页面。
7. 模块2的账号建号和授权按文档的两个接口实现。`create_user` 插入用户后按 roleCode 写默认权限；`assign_role` 会删除并重建该用户的 `user_permission` 行，旧授权和旧数据范围由事务回滚保护，历史通过 `audit_log` 的 before_json/after_json 留痕。
8. 文档模块2“负责”中还提到停用/锁定、重置密码、维护个人信息，但接口小节只定义了 create_user、assign_role 两个接口；本次没有擅自新增 REST 接口。如需要完整账号生命周期，可在此基础上补充对应接口和异常码。
9. 模块3接口小节只有 upload_import_file、get_import_batch，没有给出模板下载接口；本次实现这两个接口，尚未增加模板下载 REST。模板字段已按文档 3.5 的七类输入文件字段确定并支持中英文表头。
10. 模块3的解析只做“模板/表头/行结构”检查，不检查码表、时间倒置、关联完整性等业务规则；这些属于模块4。`totalRows`=解析到的数据行，`errorRows` 目前只计行结构错误，典型合法模板为 0。
11. 模块3没有写业务事实表；解析结果放在 `parsed/<batchNo>.json` 作为后续 Agent 预处理的输入 sidecar，原文在 `source/` 只读归档，审计记录 module=IMPORT、action=IMPORT_UPLOAD。
12. 文档 import_batch 没有 request_id 字段；本项目按“操作人 + requestId”的 SHA-256 生成稳定 `batch_no` 来实现同一请求的幂等，避免擅自增加表字段。
13. 文档模块5原先的 `query_case_data` 已按独立查询模块拆分到模块16；模块5保留 `save_case_data`，并新增编辑页接口 `get_case_for_edit` 的文档定义。本次只实现独立综合查询模块，没有实现模块5的保存/维护代码。
14. 查询模块的列表记录直接携带 `candidateLinks`、`confirmedLinks` 和 `sourceFiles`（未另设 detail 接口），符合“列表就带数组或详情单独返回”的可选设计；数组中的链路是脱敏摘要。
15. `query:read` 是独立查询模块新增的只读权限码，五类角色均有；数据的可见范围仍由 `dataScope` 决定。未登录/无权限继续使用模块1的 AuthException。
16. 为只读查询新增了 `person`、`case_report`、`candidate_link`、`confirmed_link` 表及实体，字段按文档表4-4/4-5/4-9/4-11；这些表的 task_id/venue_id/exposure_event_id 等字段当时未加物理外键，查询不依赖这些外键（venue/exposure_event 表在本轮模块12为字段引用校验而新增）。
17. 模块12为终审字段 `venue_code`/`exposure_event_no` 的引用校验新增只读 `venue`、`exposure_event` 表；`confirmed_link`/`candidate_link` 表结构未改。`review_record.result` 是实现补充字段，用于保留失败审核。`MODIFY` 视为初审修改后通过，进入 `INITIAL_APPROVED`；`MERGE` 需要 `modifiedFields.merge_target_candidate_no` 指向存在的其他候选。
18. 审核失败记录使用 `REQUIRES_NEW` 保存；成功审核、候选状态、正式链和成功审计在同一 `@Transactional` 事务中。已登录但未读到候选的失败（如无阶段权限）只有 audit_log；读到候选后的失败还会写 review_record(result=FAIL)。
19. 本轮只做模块12后端和 MockMvc 接口验证，没有新增前端页面；按“先静态线框图、后接口验证、再接前端”的顺序保留后续工作。
20. 模块13的图谱节点采用病例节点（CASE:<caseNo>）；候选边只展示仍处于待审/初审通过/待补充/终审通过的候选链，候选链 CONFIRMED/REJECTED/MERGED 不重复显示；正式边只读取 confirmed_link 的 ACTIVE。
21. `export_report` 支持 CASE/BATCH/CHAIN/OVERVIEW 四类；`report_record.approved_by` 留 null（没有文档定义的正式报告审批接口）；文件写入和 DB 记录失败时删除半成品并抛 REPORT-5001。生成中锁是单实例内存锁（课程单机范围），不是分布式锁。
22. 模块14的通知落库表 `task_notification` 是实现补表，文档对应表只列了 suspicion_item、verification_task；超时提醒由 `list_notifications` 查询前惰性刷新（无独立调度器），read 初始 false 且本轮没有自增标记已读接口。
23. 模块15新增 `audit_event` 幂等索引表（event_id/event_type/audit_id），未改已有 audit_log 字段；`append_audit_log` 只允许为当前登录用户追加（operatorId 必须等于 token 用户），按 eventId 幂等。
24. 模块13—15的后端权限沿用现有权限码：图谱/报告 `query:read`，派发任务 `link:initial_review` 或 `link:final_approve`，审计查询 `audit:read`；通知仅要求登录且只查当前用户。v17 为满足数据管理员查看任务操作记录，给数据管理员角色补充 `audit:read`，其余角色映射不变。
25. 本轮没有改模块16的接口和实现；新增的 `CaseAccessService` 抽取/复用了模块16的数据范围规则供图谱、报告、任务共享，全量回归覆盖模块16的4个既有测试。

## 12. 验证样式

手动调用已成功验证：

- `reviewer / Review@12345` 登录 HTTP 200，返回 5 个 data 字段
- 错误密码 HTTP 401，消息“用户名或密码错误”，`X-Biz-Code: AUTH-4011`
- 退出 HTTP 200，`data.logoutSuccess=true`
- 旧 token 再退出 HTTP 401
- MySQL `epidemic_chain.audit_log` 中存在 LOGIN SUCCESS、LOGIN FAIL、LOGOUT SUCCESS 记录
