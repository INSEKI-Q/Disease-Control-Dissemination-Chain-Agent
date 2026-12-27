# 流调传播链智能研判系统——模块1：用户认证与权限

本工程只实现需求分析文档中的 **3.7.1 模块接口设定（1）用户认证与权限模块**，不包含用户与权限管理、数据导入、Agent 等其他模块，前端未实现。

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

## 2. 技术栈

- Java 17（本机使用 JDK 21 运行）
- Spring Boot 3.3.5
- Spring Security 6
- MyBatis-Plus 3.5.5 + MySQL 8.0
- Spring Web / Bean Validation
- JWT HS256（项目内 `JwtService` 实现，不依赖外部 JWT 库）
- JUnit 5/6 + MockMvc + AssertJ + Mockito
- Maven

## 3. 目录

```text
src/main/java/com/zhanghanwen/epidemicchain/
├── EpidemicChainAuthApplication.java
├── common/api/Result.java                      统一返回 Result{code,message,data}
├── common/exception/                            BizException、AuthException、全局异常处理
├── config/SecurityConfig.java                   Spring Security、CORS、过滤器链
├── config/JwtProperties.java                    JWT 配置
├── config/ClockConfig.java                      JWT 测试可注入的时钟
└── auth/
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
```

## 4. 数据库

- 开发库：`epidemic_chain`
- 测试库：`epidemic_chain_test`
- 启动时通过 `spring.sql.init` 自动执行 [schema.sql](src/main/resources/schema.sql) 和 [data.sql](src/main/resources/data.sql)。
- 使用文档表4-1 `sys_user`、表4-2 `user_permission`、表4-12 `audit_log`，字段按文档；默认补充 `id`、`created_at`，可更新表补充 `updated_at`。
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

本机已执行通过 **15 个测试**，覆盖：

- 正确登录、登录响应字段
- 密码格式错误、错误密码、未知用户
- DISABLED、LOCKED 账号
- 未登录、坏 token、签名篡改 token
- 注销后旧 token 失效
- `@PreAuthorize` 权限码检查
- 账号状态变更使旧 token 失效
- JWT 签发、验签、过期
- 数据范围 ALL/ORG/REGION/NONE 判断

测试使用 `epidemic_chain_test` 数据库，不影响开发库 `epidemic_chain`。

## 11. 当前实现的设计取舍

1. 文档 `login` 只返回单个 `roleCode`、`dataScope`，但 `user_permission` 表允许多行。本项目按 `id` 升序取第一条 ACTIVE 权限的角色作为 `roleCode`；`dataScope` 若存在“全部”则返回“全部”，否则返回第一条有效范围。若以后允许一人多角色，建议把返回字段改为数组或明确“主角色”，属于待确认项。
2. 注销黑名单使用单机内存 `ConcurrentHashMap`，符合文档“本机或校内单机演示、不做高可用和分布式部署”的范围；进程重启会丢失黑名单，但 JWT 仍有过期时间。正式部署应改用 Redis 或 token_version。
3. JWT 使用项目内 HS256 实现（HMAC-SHA256 + Base64URL），没有引入额外 JWT 依赖；签名密钥可通过 `JWT_SECRET` 覆盖。
4. 密码格式规则（8—64 位，至少一个字母和一个数字）文档未细化，本项目作为课程实现约定写入 `AuthService`，后续可以改成配置。
5. `audit_log` 登录成功记录与登录业务处于同一事务；失败记录使用 `REQUIRES_NEW`，避免登录异常回滚把失败审计也回滚。
6. 模块 1 不包含用户创建、角色分配、密码重置和前端页面；这些属于模块 2 或后续页面。

## 12. 验证样式

手动调用已成功验证：

- `reviewer / Review@12345` 登录 HTTP 200，返回 5 个 data 字段
- 错误密码 HTTP 401，消息“用户名或密码错误”，`X-Biz-Code: AUTH-4011`
- 退出 HTTP 200，`data.logoutSuccess=true`
- 旧 token 再退出 HTTP 401
- MySQL `epidemic_chain.audit_log` 中存在 LOGIN SUCCESS、LOGIN FAIL、LOGOUT SUCCESS 记录
