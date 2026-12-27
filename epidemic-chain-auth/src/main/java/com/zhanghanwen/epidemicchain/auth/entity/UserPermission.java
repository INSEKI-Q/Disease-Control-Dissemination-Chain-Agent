package com.zhanghanwen.epidemicchain.auth.entity;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;
import lombok.Data;

import java.time.LocalDateTime;

/**
 * 对应文档表4-2 人员权限表（user_permission）。
 */
@Data
@TableName("user_permission")
public class UserPermission {

    @TableId(type = IdType.AUTO)
    private Long id;

    private Long userId;
    private String roleCode;
    private String permissionCode;
    private String dataScope;
    private Long grantedBy;
    private LocalDateTime grantedAt;
    private String status;
    private LocalDateTime createdAt;
    private LocalDateTime updatedAt;
}
