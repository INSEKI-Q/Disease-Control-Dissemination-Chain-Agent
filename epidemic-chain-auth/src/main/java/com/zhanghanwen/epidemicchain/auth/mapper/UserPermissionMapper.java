package com.zhanghanwen.epidemicchain.auth.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.zhanghanwen.epidemicchain.auth.entity.UserPermission;
import org.apache.ibatis.annotations.Mapper;

@Mapper
public interface UserPermissionMapper extends BaseMapper<UserPermission> {
}
