package com.zhanghanwen.epidemicchain.importing.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.zhanghanwen.epidemicchain.importing.entity.ImportBatch;
import org.apache.ibatis.annotations.Mapper;

@Mapper
public interface ImportBatchMapper extends BaseMapper<ImportBatch> {
}
