package com.zhanghanwen.epidemicchain.audit.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.zhanghanwen.epidemicchain.audit.entity.AuditEvent;
import org.apache.ibatis.annotations.Mapper;

@Mapper
public interface AuditEventMapper extends BaseMapper<AuditEvent> {
}
