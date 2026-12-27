package com.zhanghanwen.epidemicchain.auth.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.zhanghanwen.epidemicchain.auth.entity.AuditLog;
import org.apache.ibatis.annotations.Mapper;

@Mapper
public interface AuditLogMapper extends BaseMapper<AuditLog> {
}
