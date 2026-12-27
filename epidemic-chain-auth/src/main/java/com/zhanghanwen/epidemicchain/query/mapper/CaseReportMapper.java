package com.zhanghanwen.epidemicchain.query.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.zhanghanwen.epidemicchain.query.entity.CaseReport;
import org.apache.ibatis.annotations.Mapper;

@Mapper
public interface CaseReportMapper extends BaseMapper<CaseReport> {
}
