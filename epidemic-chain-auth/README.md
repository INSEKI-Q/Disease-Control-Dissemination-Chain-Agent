# 流调传播链智能研判系统——模块1、2、3、16：认证权限、数据接入与综合查询

本工程已实现需求分析文档中的 **3.7.1 模块接口设定（1）用户认证与权限模块（2）用户与权限管理模块（3）数据接入与解析模块（16）综合查询模块**，不包含数据校验与预处理、Agent 等其他模块，前端未实现。报告已同步把 `query_case_data` 从模块5移到独立模块16，模块5只保留业务数据维护边界；模块5的维护接口本次未在代码中实现。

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
└── query/
    ├── controller/QueryController.java           query_case_data（POST JSON）
    ├── service/QueryService.java                 只读聚合、数据范围、分页、排序
    ├── dto/SearchRequest.java                    search/page/size/sort/includeHistory
    ├── dto/SearchResponse.java                   SearchResponse
    ├── dto/CaseSearchRecord.java                 病例摘要 + sourceFiles + 两类链路
    ├── entity/                                   Person、CaseReport、CandidateLink、ConfirmedLink
    └── mapper/*.java                             MyBatis-Plus Mapper（只读使用）
```

## 4. 数据库

- 开发库：`epidemic_chain`
- 测试库：`epidemic_chain_test`
- 启动时通过 `spring.sql.init` 自动执行 [schema.sql](src/main/resources/schema.sql) 和 [data.sql](src/main/resources/data.sql)。
- 使用文档表4-1 `sys_user`、表4-2 `user_permission`、表4-12 `audit_log`，字段按文档；默认补充 `id`、`created_at`，可更新表补充 `updated_at`。
- 模块3新增文档表4-3 `import_batch` 和表4-13 中 `source_file`，字段按文档表格；`source_file.sha256` 唯一索引用于重复导入判断。
- 为实现模块16的只读查询，按文档表4-4、4-5、4-9、4-11 新增 `person`、`case_report`、`candidate_link`、`confirmed_link` 表；查询模块只读这些表，不修改任何业务数据或链路状态。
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
| 数据管理员 | data:import、query:read |
| 研判复核人员 | link:initial_review、query:read |
| 专家/科室负责人 | link:final_approve、query:read |
| 审计人员 | audit:read、query:read |

`query:read` 是模块16引入的只读权限码；已有种子账号的该权限行由 `data.sql` 补齐，`create_user`/`assign_role` 也会按角色写入。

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

本机已执行通过 **31 个测试**，覆盖：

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
16. 为只读查询新增了 `person`、`case_report`、`candidate_link`、`confirmed_link` 表及实体，字段按文档表4-4/4-5/4-9/4-11；`candidate_link.task_id`、`venue_id` 和 `confirmed_link.exposure_event_id`、`venue_id` 等引用未实现表的字段暂未加物理外键，查询不依赖这些外键。

## 12. 验证样式

手动调用已成功验证：

- `reviewer / Review@12345` 登录 HTTP 200，返回 5 个 data 字段
- 错误密码 HTTP 401，消息“用户名或密码错误”，`X-Biz-Code: AUTH-4011`
- 退出 HTTP 200，`data.logoutSuccess=true`
- 旧 token 再退出 HTTP 401
- MySQL `epidemic_chain.audit_log` 中存在 LOGIN SUCCESS、LOGIN FAIL、LOGOUT SUCCESS 记录
