-- 课程演示用合成账号。密码仅用于本地演示；真实部署必须由管理员通过用户管理模块创建。
-- 密码对应：
-- admin/Admin@12345、data_admin/Data@12345、reviewer/Review@12345、
-- expert/Expert@12345、auditor/Audit@12345、disabled_user/Disabled@12345、
-- locked_user/Locked@12345。

INSERT IGNORE INTO sys_user
    (id, username, password_hash, real_name, org_code, region_code, phone_cipher, status, last_login_at)
VALUES
    (1, 'admin', '$2a$10$jnEpRhwjRj/02mJTTrn60e8j5PvpDJ7wAar0dQj/Vvk4M3wu6cvG.', '系统管理员', 'CDC000', '330000', NULL, 'ACTIVE', NULL),
    (2, 'data_admin', '$2a$10$cFC5V3rhbJ2TQwweoS1NOO6Kk.EZOABb7FCgAhxzAHQ7LID25.PgO', '数据管理员', 'CDC3301', '330100', NULL, 'ACTIVE', NULL),
    (3, 'reviewer', '$2a$10$jIWm4zDH645ozSJemWxELOrvEi0OxLaGh7sYIhKZ5LcKuUnPIm9vK', '研判复核人员', 'CDC3301', '330100', NULL, 'ACTIVE', NULL),
    (4, 'expert', '$2a$10$3S.qNLxJkBC7M5xYQybhGOMsGMDDFekMlBLhJV3uzUAIqsrkq247S', '专家/科室负责人', 'CDC3301', '330100', NULL, 'ACTIVE', NULL),
    (5, 'auditor', '$2a$10$OgQ6x6Kg/5uGiO4aNvNsbei4o9a3Vmq4r8VXuqkMZdt.4BTbQXNdW', '审计人员', 'CDC3301', '330100', NULL, 'ACTIVE', NULL),
    (6, 'disabled_user', '$2a$10$zWVJtdC/1yjImVwi6O/IfuZuGOMwEMq0yOlVdLj4DSV5sEFc21l2y', '停用测试账号', 'CDC3301', '330100', NULL, 'DISABLED', NULL),
    (7, 'locked_user', '$2a$10$PSYKcUTyYYQ/4XY.akmtWuiC.b8ur4XvWSKmpYfvOMQkCwzrSQSGi', '锁定测试账号', 'CDC3301', '330100', NULL, 'LOCKED', NULL);

INSERT IGNORE INTO user_permission
    (user_id, role_code, permission_code, data_scope, granted_by, granted_at, status)
VALUES
    (1, '系统管理员', 'user:manage', '全部', 1, NOW(), 'ACTIVE'),
    (1, '系统管理员', 'permission:manage', '全部', 1, NOW(), 'ACTIVE'),
    (1, '系统管理员', 'audit:read', '全部', 1, NOW(), 'ACTIVE'),
    (1, '系统管理员', 'query:read', '全部', 1, NOW(), 'ACTIVE'),
    (2, '数据管理员', 'data:import', 'CDC3301', 1, NOW(), 'ACTIVE'),
    (2, '数据管理员', 'query:read', 'CDC3301', 1, NOW(), 'ACTIVE'),
    (2, '数据管理员', 'audit:read', 'CDC3301', 1, NOW(), 'ACTIVE'),
    (3, '研判复核人员', 'link:initial_review', '330100', 1, NOW(), 'ACTIVE'),
    (3, '研判复核人员', 'query:read', '330100', 1, NOW(), 'ACTIVE'),
    (4, '专家/科室负责人', 'link:final_approve', '330100', 1, NOW(), 'ACTIVE'),
    (4, '专家/科室负责人', 'query:read', '330100', 1, NOW(), 'ACTIVE'),
    (5, '审计人员', 'audit:read', '全部', 1, NOW(), 'ACTIVE'),
    (5, '审计人员', 'query:read', '全部', 1, NOW(), 'ACTIVE'),
    (6, '研判复核人员', 'link:initial_review', '330100', 1, NOW(), 'ACTIVE'),
    (6, '研判复核人员', 'query:read', '330100', 1, NOW(), 'ACTIVE'),
    (7, '专家/科室负责人', 'link:final_approve', '330100', 1, NOW(), 'ACTIVE'),
    (7, '专家/科室负责人', 'query:read', '330100', 1, NOW(), 'ACTIVE');
