package com.zhanghanwen.epidemicchain.query.service;

import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.zhanghanwen.epidemicchain.auth.entity.SysUser;
import com.zhanghanwen.epidemicchain.auth.mapper.SysUserMapper;
import com.zhanghanwen.epidemicchain.auth.security.LoginUser;
import com.zhanghanwen.epidemicchain.auth.service.DataScope;
import com.zhanghanwen.epidemicchain.auth.service.DataScopeService;
import com.zhanghanwen.epidemicchain.auth.service.DataScopeType;
import com.zhanghanwen.epidemicchain.common.exception.AuthException;
import com.zhanghanwen.epidemicchain.importing.entity.ImportBatch;
import com.zhanghanwen.epidemicchain.importing.mapper.ImportBatchMapper;
import com.zhanghanwen.epidemicchain.query.entity.CandidateLink;
import com.zhanghanwen.epidemicchain.query.entity.CaseReport;
import com.zhanghanwen.epidemicchain.query.mapper.CaseReportMapper;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.util.List;

/**
 * 模块16的查询条件解析器抽取出的只读数据范围工具，
 * 供图谱、报告、核查任务等模块复用同一套 dataScope 规则。
 */
@Service
@RequiredArgsConstructor
public class CaseAccessService {

    private final DataScopeService dataScopeService;
    private final CaseReportMapper caseReportMapper;
    private final ImportBatchMapper importBatchMapper;
    private final SysUserMapper sysUserMapper;

    public DataScope requireScope(LoginUser user) {
        DataScope scope = dataScopeService.resolve(user);
        if (scope.type() == DataScopeType.NONE) {
            throw new AuthException(AuthException.FORBIDDEN, "无权限");
        }
        return scope;
    }

    /**
     * 当前用户可见的病例；ALL 全部、REGION 按 region_code、ORG 按来源批次上传人机构。
     */
    public List<CaseReport> visibleCases(LoginUser user) {
        DataScope scope = requireScope(user);
        return switch (scope.type()) {
            case ALL -> caseReportMapper.selectList(null);
            case REGION -> {
                if (scope.value() == null || scope.value().isBlank()) {
                    yield List.of();
                }
                yield caseReportMapper.selectList(
                        Wrappers.<CaseReport>lambdaQuery()
                                .eq(CaseReport::getRegionCode, scope.value())
                );
            }
            case ORG -> {
                if (scope.value() == null || scope.value().isBlank()) {
                    yield List.of();
                }
                List<Long> userIds = sysUserMapper.selectList(
                                Wrappers.<SysUser>lambdaQuery().eq(SysUser::getOrgCode, scope.value()))
                        .stream().map(SysUser::getId).toList();
                if (userIds.isEmpty()) {
                    yield List.of();
                }
                List<Long> batchIds = importBatchMapper.selectList(
                                Wrappers.<ImportBatch>lambdaQuery()
                                        .in(ImportBatch::getUploadedBy, userIds))
                        .stream().map(ImportBatch::getId).toList();
                if (batchIds.isEmpty()) {
                    yield List.of();
                }
                yield caseReportMapper.selectList(
                        Wrappers.<CaseReport>lambdaQuery()
                                .in(CaseReport::getImportBatchId, batchIds)
                );
            }
            case NONE -> List.of();
        };
    }

    public boolean canAccessCase(LoginUser user, CaseReport report) {
        if (report == null) {
            return false;
        }
        DataScope scope = requireScope(user);
        return switch (scope.type()) {
            case ALL -> true;
            case REGION -> scope.value() != null && scope.value().equals(report.getRegionCode());
            case ORG -> {
                String orgCode = orgCodeOfCase(report);
                yield orgCode != null && orgCode.equals(scope.value());
            }
            case NONE -> false;
        };
    }

    public boolean canAccessCandidate(LoginUser user, CandidateLink candidate) {
        if (candidate == null || candidate.getTargetCaseId() == null) {
            return false;
        }
        CaseReport target = caseReportMapper.selectById(candidate.getTargetCaseId());
        if (!canAccessCase(user, target)) {
            return false;
        }
        if (candidate.getSourceCaseId() != null) {
            CaseReport source = caseReportMapper.selectById(candidate.getSourceCaseId());
            return canAccessCase(user, source);
        }
        return true;
    }

    private String orgCodeOfCase(CaseReport report) {
        if (report.getImportBatchId() == null) {
            return null;
        }
        ImportBatch batch = importBatchMapper.selectById(report.getImportBatchId());
        if (batch == null || batch.getUploadedBy() == null) {
            return null;
        }
        SysUser uploader = sysUserMapper.selectById(batch.getUploadedBy());
        return uploader == null ? null : uploader.getOrgCode();
    }
}
