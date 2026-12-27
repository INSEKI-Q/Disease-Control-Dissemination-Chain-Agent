package com.zhanghanwen.epidemicchain.query.service;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.zhanghanwen.epidemicchain.auth.entity.SysUser;
import com.zhanghanwen.epidemicchain.auth.mapper.SysUserMapper;
import com.zhanghanwen.epidemicchain.auth.security.LoginUser;
import com.zhanghanwen.epidemicchain.auth.security.SecurityUtils;
import com.zhanghanwen.epidemicchain.auth.service.DataScope;
import com.zhanghanwen.epidemicchain.auth.service.DataScopeService;
import com.zhanghanwen.epidemicchain.auth.service.DataScopeType;
import com.zhanghanwen.epidemicchain.auth.service.PermissionChecker;
import com.zhanghanwen.epidemicchain.common.exception.AuthException;
import com.zhanghanwen.epidemicchain.common.exception.QueryException;
import com.zhanghanwen.epidemicchain.importing.entity.ImportBatch;
import com.zhanghanwen.epidemicchain.importing.entity.SourceFile;
import com.zhanghanwen.epidemicchain.importing.mapper.ImportBatchMapper;
import com.zhanghanwen.epidemicchain.importing.mapper.SourceFileMapper;
import com.zhanghanwen.epidemicchain.query.dto.CandidateLinkSummary;
import com.zhanghanwen.epidemicchain.query.dto.CaseSearchRecord;
import com.zhanghanwen.epidemicchain.query.dto.ConfirmedLinkSummary;
import com.zhanghanwen.epidemicchain.query.dto.SearchCriteria;
import com.zhanghanwen.epidemicchain.query.dto.SearchRequest;
import com.zhanghanwen.epidemicchain.query.dto.SearchResponse;
import com.zhanghanwen.epidemicchain.query.dto.SourceFileSummary;
import com.zhanghanwen.epidemicchain.query.entity.CandidateLink;
import com.zhanghanwen.epidemicchain.query.entity.CaseReport;
import com.zhanghanwen.epidemicchain.query.entity.ConfirmedLink;
import com.zhanghanwen.epidemicchain.query.entity.Person;
import com.zhanghanwen.epidemicchain.query.mapper.CandidateLinkMapper;
import com.zhanghanwen.epidemicchain.query.mapper.CaseReportMapper;
import com.zhanghanwen.epidemicchain.query.mapper.ConfirmedLinkMapper;
import com.zhanghanwen.epidemicchain.query.mapper.PersonMapper;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;

/**
 * 模块16：综合查询模块。
 *
 * 只读聚合 case_report 事实数据 + source_file 来源文件 + candidate_link 候选链
 * + confirmed_link 正式主链。查询不写任何业务记录、不修改任何状态。
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class QueryService {

    private static final int DEFAULT_PAGE_SIZE = 20;
    private static final int MAX_PAGE_SIZE = 100;

    private final CaseReportMapper caseReportMapper;
    private final PersonMapper personMapper;
    private final SourceFileMapper sourceFileMapper;
    private final CandidateLinkMapper candidateLinkMapper;
    private final ConfirmedLinkMapper confirmedLinkMapper;
    private final ImportBatchMapper importBatchMapper;
    private final SysUserMapper sysUserMapper;
    private final DataScopeService dataScopeService;
    private final PermissionChecker permissionChecker;

    @Transactional(readOnly = true)
    public SearchResponse searchCases(SearchRequest request) {
        permissionChecker.requirePermission("query:read");
        LoginUser operator = SecurityUtils.currentUser();

        SearchRequest safeRequest = request == null
                ? new SearchRequest(null, null, null, null, null, null)
                : request;
        SearchCriteria criteria = safeRequest.search() == null
                ? SearchCriteria.empty()
                : safeRequest.search();
        int page = safeRequest.page() == null ? 1 : safeRequest.page();
        int size = safeRequest.size() == null ? DEFAULT_PAGE_SIZE : safeRequest.size();
        validatePaging(page, size);
        validateTimeRange(criteria);

        String sortBy = normalizeSortBy(safeRequest.sortBy());
        String sortOrder = normalizeSortOrder(safeRequest.sortOrder());
        boolean includeHistory = Boolean.TRUE.equals(safeRequest.includeHistory());
        DataScope scope = dataScopeService.resolve(operator);
        if (scope.type() == DataScopeType.NONE) {
            throw new AuthException(AuthException.FORBIDDEN, "无权限");
        }

        try {
            LambdaQueryWrapper<CaseReport> wrapper = Wrappers.lambdaQuery();
            applySearchConditions(wrapper, criteria);
            applyDataScope(wrapper, scope);

            long total = caseReportMapper.selectCount(wrapper);
            if (total == 0) {
                logQuery(operator, page, size, 0);
                return new SearchResponse(List.of(), 0, page, size);
            }

            applySort(wrapper, sortBy, sortOrder);
            long offset = (long) (page - 1) * size;
            wrapper.last("LIMIT " + offset + ", " + size);
            List<CaseReport> cases = caseReportMapper.selectList(wrapper);
            List<CaseSearchRecord> records = buildRecords(cases, includeHistory);
            logQuery(operator, page, size, records.size());
            return new SearchResponse(records, total, page, size);
        } catch (QueryException | AuthException exception) {
            throw exception;
        } catch (RuntimeException exception) {
            log.error("Case query failed: operatorId={}", operator.getId(), exception);
            throw new QueryException(QueryException.QUERY_FAILED, "查询失败");
        }
    }

    private void validatePaging(int page, int size) {
        if (page < 1 || size < 1 || size > MAX_PAGE_SIZE) {
            throw new QueryException(QueryException.PARAM_ERROR, "参数错误");
        }
    }

    private void validateTimeRange(SearchCriteria criteria) {
        if (criteria.onsetStart() != null && criteria.onsetEnd() != null
                && criteria.onsetStart().isAfter(criteria.onsetEnd())) {
            throw new QueryException(QueryException.PARAM_ERROR, "参数错误");
        }
    }

    private void applySearchConditions(LambdaQueryWrapper<CaseReport> wrapper, SearchCriteria criteria) {
        String keyword = trimToNull(criteria.keyword());
        if (keyword != null) {
            List<Long> personIds = personMapper.selectList(
                            Wrappers.<Person>lambdaQuery().like(Person::getPersonCode, keyword))
                    .stream()
                    .map(Person::getId)
                    .toList();
            wrapper.and(condition -> {
                condition.like(CaseReport::getCaseNo, keyword);
                if (!personIds.isEmpty()) {
                    condition.or().in(CaseReport::getPersonId, personIds);
                }
            });
        }
        String regionCode = trimToNull(criteria.regionCode());
        if (regionCode != null) {
            wrapper.eq(CaseReport::getRegionCode, regionCode);
        }
        String caseType = trimToNull(criteria.caseType());
        if (caseType != null) {
            wrapper.eq(CaseReport::getCaseType, caseType);
        }
        String currentStatus = trimToNull(criteria.currentStatus());
        if (currentStatus != null) {
            wrapper.eq(CaseReport::getCurrentStatus, currentStatus);
        }
        String dataStatus = trimToNull(criteria.dataStatus());
        if (dataStatus != null) {
            wrapper.eq(CaseReport::getDataStatus, dataStatus);
        }
        if (criteria.onsetStart() != null) {
            wrapper.ge(CaseReport::getOnsetAt, criteria.onsetStart());
        }
        if (criteria.onsetEnd() != null) {
            wrapper.le(CaseReport::getOnsetAt, criteria.onsetEnd());
        }
    }

    /**
     * 数据范围：
     * ALL -> 全部；REGION -> case_report.region_code；ORG -> 来源导入批次的上传人属于该机构。
     */
    private void applyDataScope(LambdaQueryWrapper<CaseReport> wrapper, DataScope scope) {
        switch (scope.type()) {
            case ALL -> {
                // 无附加条件
            }
            case REGION -> {
                if (scope.value() == null || scope.value().isBlank()) {
                    wrapper.apply("1 = 0");
                } else {
                    wrapper.eq(CaseReport::getRegionCode, scope.value());
                }
            }
            case ORG -> {
                if (scope.value() == null || scope.value().isBlank()) {
                    wrapper.apply("1 = 0");
                    return;
                }
                List<Long> userIds = sysUserMapper.selectList(
                                Wrappers.<SysUser>lambdaQuery().eq(SysUser::getOrgCode, scope.value()))
                        .stream()
                        .map(SysUser::getId)
                        .toList();
                if (userIds.isEmpty()) {
                    wrapper.apply("1 = 0");
                    return;
                }
                List<Long> batchIds = importBatchMapper.selectList(
                                Wrappers.<ImportBatch>lambdaQuery().in(ImportBatch::getUploadedBy, userIds))
                        .stream()
                        .map(ImportBatch::getId)
                        .toList();
                if (batchIds.isEmpty()) {
                    wrapper.apply("1 = 0");
                } else {
                    wrapper.in(CaseReport::getImportBatchId, batchIds);
                }
            }
            case NONE -> throw new AuthException(AuthException.FORBIDDEN, "无权限");
        }
    }

    private void applySort(LambdaQueryWrapper<CaseReport> wrapper, String sortBy, String sortOrder) {
        boolean ascending = !"DESC".equals(sortOrder);
        switch (sortBy) {
            case "caseno" -> wrapper.orderBy(true, ascending, CaseReport::getCaseNo);
            case "onsetat" -> wrapper.orderBy(true, ascending, CaseReport::getOnsetAt);
            case "consultat" -> wrapper.orderBy(true, ascending, CaseReport::getConsultAt);
            case "diagnosisat" -> wrapper.orderBy(true, ascending, CaseReport::getDiagnosisAt);
            case "reportat" -> wrapper.orderBy(true, ascending, CaseReport::getReportAt);
            case "createdat" -> wrapper.orderBy(true, ascending, CaseReport::getCreatedAt);
            default -> throw new QueryException(QueryException.PARAM_ERROR, "参数错误");
        }
        wrapper.orderByAsc(CaseReport::getId);
    }

    private String normalizeSortBy(String sortBy) {
        if (sortBy == null || sortBy.isBlank()) {
            return "caseno";
        }
        return sortBy.trim().toLowerCase(Locale.ROOT).replace("_", "");
    }

    private String normalizeSortOrder(String sortOrder) {
        if (sortOrder == null || sortOrder.isBlank()) {
            return "ASC";
        }
        String normalized = sortOrder.trim().toUpperCase(Locale.ROOT);
        if (!"ASC".equals(normalized) && !"DESC".equals(normalized)) {
            throw new QueryException(QueryException.PARAM_ERROR, "参数错误");
        }
        return normalized;
    }

    private List<CaseSearchRecord> buildRecords(List<CaseReport> cases, boolean includeHistory) {
        if (cases.isEmpty()) {
            return List.of();
        }

        Set<Long> personIds = cases.stream()
                .map(CaseReport::getPersonId)
                .filter(id -> id != null)
                .collect(Collectors.toSet());
        Map<Long, Person> personsById = personIds.isEmpty()
                ? new HashMap<>()
                : personMapper.selectBatchIds(personIds).stream()
                .collect(Collectors.toMap(Person::getId, Function.identity()));

        Set<Long> sourceFileIds = cases.stream()
                .map(CaseReport::getSourceFileId)
                .filter(id -> id != null)
                .collect(Collectors.toSet());
        Map<Long, SourceFile> filesById = sourceFileIds.isEmpty()
                ? new HashMap<>()
                : sourceFileMapper.selectBatchIds(sourceFileIds).stream()
                .collect(Collectors.toMap(SourceFile::getId, Function.identity()));

        List<Long> caseIds = cases.stream().map(CaseReport::getId).toList();
        List<CandidateLink> candidateLinks = candidateLinkMapper.selectList(
                Wrappers.<CandidateLink>lambdaQuery()
                        .and(wrapper -> wrapper.in(CandidateLink::getSourceCaseId, caseIds)
                                .or()
                                .in(CandidateLink::getTargetCaseId, caseIds))
                        .orderByAsc(CandidateLink::getId)
        );
        LambdaQueryWrapper<ConfirmedLink> confirmedQuery = Wrappers.<ConfirmedLink>lambdaQuery()
                .and(wrapper -> wrapper.in(ConfirmedLink::getSourceCaseId, caseIds)
                        .or()
                        .in(ConfirmedLink::getTargetCaseId, caseIds))
                .orderByAsc(ConfirmedLink::getId);
        if (!includeHistory) {
            confirmedQuery.eq(ConfirmedLink::getStatus, "ACTIVE");
        }
        List<ConfirmedLink> confirmedLinks = confirmedLinkMapper.selectList(confirmedQuery);

        Set<Long> linkedCaseIds = new HashSet<>(caseIds);
        candidateLinks.forEach(link -> {
            if (link.getSourceCaseId() != null) {
                linkedCaseIds.add(link.getSourceCaseId());
            }
            if (link.getTargetCaseId() != null) {
                linkedCaseIds.add(link.getTargetCaseId());
            }
        });
        confirmedLinks.forEach(link -> {
            if (link.getSourceCaseId() != null) {
                linkedCaseIds.add(link.getSourceCaseId());
            }
            if (link.getTargetCaseId() != null) {
                linkedCaseIds.add(link.getTargetCaseId());
            }
        });
        Map<Long, String> caseNumbersById = linkedCaseIds.isEmpty()
                ? Map.of()
                : caseReportMapper.selectBatchIds(linkedCaseIds).stream()
                .collect(Collectors.toMap(CaseReport::getId, CaseReport::getCaseNo));

        Map<Long, List<CandidateLink>> candidatesByCase = new HashMap<>();
        for (CandidateLink link : candidateLinks) {
            if (link.getSourceCaseId() != null) {
                candidatesByCase.computeIfAbsent(link.getSourceCaseId(), key -> new ArrayList<>()).add(link);
            }
            if (link.getTargetCaseId() != null && !link.getTargetCaseId().equals(link.getSourceCaseId())) {
                candidatesByCase.computeIfAbsent(link.getTargetCaseId(), key -> new ArrayList<>()).add(link);
            }
        }
        Map<Long, List<ConfirmedLink>> confirmedByCase = new HashMap<>();
        for (ConfirmedLink link : confirmedLinks) {
            if (link.getSourceCaseId() != null) {
                confirmedByCase.computeIfAbsent(link.getSourceCaseId(), key -> new ArrayList<>()).add(link);
            }
            if (link.getTargetCaseId() != null && !link.getTargetCaseId().equals(link.getSourceCaseId())) {
                confirmedByCase.computeIfAbsent(link.getTargetCaseId(), key -> new ArrayList<>()).add(link);
            }
        }

        List<CaseSearchRecord> records = new ArrayList<>(cases.size());
        for (CaseReport caseReport : cases) {
            Person person = personsById.get(caseReport.getPersonId());
            SourceFile sourceFile = filesById.get(caseReport.getSourceFileId());
            List<SourceFileSummary> sourceFiles = sourceFile == null
                    ? List.of()
                    : List.of(new SourceFileSummary(
                    sourceFile.getId(),
                    sourceFile.getSourceType(),
                    sourceFile.getOriginalName(),
                    sourceFile.getSha256(),
                    sourceFile.getParseStatus()
            ));
            List<CandidateLinkSummary> candidates = candidatesByCase
                    .getOrDefault(caseReport.getId(), List.of())
                    .stream()
                    .map(link -> toCandidateSummary(link, caseNumbersById))
                    .toList();
            List<ConfirmedLinkSummary> confirmed = confirmedByCase
                    .getOrDefault(caseReport.getId(), List.of())
                    .stream()
                    .map(link -> toConfirmedSummary(link, caseNumbersById))
                    .toList();
            records.add(new CaseSearchRecord(
                    caseReport.getId(),
                    caseReport.getCaseNo(),
                    person == null ? null : person.getPersonCode(),
                    caseReport.getCaseType(),
                    caseReport.getClinicalSeverity(),
                    caseReport.getOnsetAt(),
                    caseReport.getConsultAt(),
                    caseReport.getDiagnosisAt(),
                    caseReport.getReportAt(),
                    caseReport.getIsolationStartAt(),
                    caseReport.getCurrentStatus(),
                    caseReport.getVaccineDoses(),
                    caseReport.getRegionCode(),
                    caseReport.getDataStatus(),
                    caseReport.getSourceFileId(),
                    caseReport.getImportBatchId(),
                    sourceFiles,
                    candidates,
                    confirmed
            ));
        }
        return records;
    }

    private CandidateLinkSummary toCandidateSummary(CandidateLink link, Map<Long, String> caseNumbersById) {
        return new CandidateLinkSummary(
                link.getId(),
                link.getCandidateNo(),
                link.getTaskId(),
                link.getSourceCaseId(),
                caseNumbersById.get(link.getSourceCaseId()),
                link.getTargetCaseId(),
                caseNumbersById.get(link.getTargetCaseId()),
                link.getRelationType(),
                link.getRiskLevel(),
                link.getRiskScore(),
                link.getSuggestedGeneration(),
                link.getExposureStart(),
                link.getExposureEnd(),
                link.getStatus(),
                link.getVersionNo()
        );
    }

    private ConfirmedLinkSummary toConfirmedSummary(ConfirmedLink link, Map<Long, String> caseNumbersById) {
        return new ConfirmedLinkSummary(
                link.getId(),
                link.getLinkNo(),
                link.getSourceCaseId(),
                caseNumbersById.get(link.getSourceCaseId()),
                link.getTargetCaseId(),
                caseNumbersById.get(link.getTargetCaseId()),
                link.getRelationType(),
                link.getGeneration(),
                link.getExposureStart(),
                link.getExposureEnd(),
                link.getFinalRiskLevel(),
                link.getStatus(),
                link.getVersionNo()
        );
    }

    private void logQuery(LoginUser operator, int page, int size, int recordCount) {
        log.info("Comprehensive case query: operatorId={} page={} size={} records={}",
                operator.getId(), page, size, recordCount);
    }

    private String trimToNull(String value) {
        if (value == null) {
            return null;
        }
        String trimmed = value.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }
}
