package com.zhanghanwen.epidemicchain.report.service;

import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.zhanghanwen.epidemicchain.audit.service.AuditLogService;
import com.zhanghanwen.epidemicchain.auth.security.LoginUser;
import com.zhanghanwen.epidemicchain.auth.security.SecurityUtils;
import com.zhanghanwen.epidemicchain.auth.service.PermissionChecker;
import com.zhanghanwen.epidemicchain.common.exception.AuthException;
import com.zhanghanwen.epidemicchain.common.exception.ReportException;
import com.zhanghanwen.epidemicchain.importing.entity.ImportBatch;
import com.zhanghanwen.epidemicchain.importing.entity.SourceFile;
import com.zhanghanwen.epidemicchain.importing.mapper.ImportBatchMapper;
import com.zhanghanwen.epidemicchain.importing.mapper.SourceFileMapper;
import com.zhanghanwen.epidemicchain.query.entity.CandidateLink;
import com.zhanghanwen.epidemicchain.query.entity.CaseReport;
import com.zhanghanwen.epidemicchain.query.entity.ConfirmedLink;
import com.zhanghanwen.epidemicchain.query.entity.Person;
import com.zhanghanwen.epidemicchain.query.mapper.CandidateLinkMapper;
import com.zhanghanwen.epidemicchain.query.mapper.CaseReportMapper;
import com.zhanghanwen.epidemicchain.query.mapper.ConfirmedLinkMapper;
import com.zhanghanwen.epidemicchain.query.mapper.PersonMapper;
import com.zhanghanwen.epidemicchain.query.service.CaseAccessService;
import com.zhanghanwen.epidemicchain.report.config.ReportStorageProperties;
import com.zhanghanwen.epidemicchain.report.dto.ReportExportRequest;
import com.zhanghanwen.epidemicchain.report.dto.ReportExportResponse;
import com.zhanghanwen.epidemicchain.report.entity.ReportRecord;
import com.zhanghanwen.epidemicchain.report.mapper.ReportRecordMapper;
import com.zhanghanwen.epidemicchain.review.entity.ReviewRecord;
import com.zhanghanwen.epidemicchain.review.entity.Venue;
import com.zhanghanwen.epidemicchain.review.mapper.ReviewRecordMapper;
import com.zhanghanwen.epidemicchain.review.mapper.VenueMapper;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;

/**
 * 模块13 报告生成器：按病例、批次、链或总览导出 WORD/PDF/EXCEL 报告，
 * 写 report_record 并追加导出审计；不修改候选链/正式链。
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class ReportService {

    private static final Set<String> REPORT_FORMATS = Set.of("WORD", "PDF", "EXCEL");
    private final CaseReportMapper caseReportMapper;
    private final PersonMapper personMapper;
    private final ImportBatchMapper importBatchMapper;
    private final SourceFileMapper sourceFileMapper;
    private final CandidateLinkMapper candidateLinkMapper;
    private final ConfirmedLinkMapper confirmedLinkMapper;
    private final VenueMapper venueMapper;
    private final ReviewRecordMapper reviewRecordMapper;
    private final ReportRecordMapper reportRecordMapper;
    private final CaseAccessService caseAccessService;
    private final PermissionChecker permissionChecker;
    private final ReportFileRenderer reportFileRenderer;
    private final ReportGenerationLock reportGenerationLock;
    private final ReportStorageProperties storageProperties;
    private final AuditLogService auditLogService;

    @Transactional
    public ReportExportResponse exportReport(ReportExportRequest request) {
        permissionChecker.requirePermission("query:read");
        LoginUser operator = SecurityUtils.currentUser();
        NormalizedRequest normalized = normalize(request);
        ReportData data = loadData(operator, normalized);
        boolean acquired = reportGenerationLock.tryAcquire(
                normalized.kind().name(), normalized.targetNo(), normalized.format()
        );
        if (!acquired) {
            throw new ReportException(ReportException.GENERATING, "报表生成中");
        }
        Path filePath = null;
        try {
            LocalDateTime generatedAt = LocalDateTime.now();
            String reportNo = newReportNo(generatedAt);
            ReportDocument document = buildDocument(
                    normalized, data, reportNo, operator, generatedAt
            );
            Path root = Paths.get(storageProperties.getStorageRoot()).toAbsolutePath().normalize();
            Files.createDirectories(root);
            filePath = root.resolve(reportNo + extension(normalized.format()));
            reportFileRenderer.write(document, normalized.format(), filePath);

            ReportRecord record = new ReportRecord();
            record.setReportNo(reportNo);
            record.setReportType(normalized.kind().name());
            record.setTargetNo(normalized.targetNo());
            record.setFormat(normalized.format());
            record.setFilePath(filePath.toString());
            record.setGeneratedBy(operator.getId());
            record.setApprovedBy(null);
            record.setStatus("GENERATED");
            reportRecordMapper.insert(record);

            Map<String, Object> after = new LinkedHashMap<>();
            after.put("reportNo", reportNo);
            after.put("reportType", normalized.kind().name());
            after.put("targetNo", normalized.targetNo());
            after.put("format", normalized.format());
            after.put("filePath", filePath.toString());
            after.put("status", "GENERATED");
            auditLogService.appendInternal(
                    operator, "REPORT_EXPORTED", "REPORT", "EXPORT_REPORT",
                    "REPORT", reportNo, null, after, "SUCCESS"
            );
            return new ReportExportResponse(reportNo, filePath.toString(), "GENERATED");
        } catch (ReportException | AuthException exception) {
            deleteQuietly(filePath);
            throw exception;
        } catch (IOException | RuntimeException exception) {
            deleteQuietly(filePath);
            log.error("Report export failed: operatorId={}, reportType={}, targetNo={}, format={}",
                    operator.getId(), normalized.kind(), normalized.targetNo(), normalized.format(), exception);
            throw new ReportException(ReportException.EXPORT_FAILED, "报告导出失败");
        } finally {
            reportGenerationLock.release(
                    normalized.kind().name(), normalized.targetNo(), normalized.format()
            );
        }
    }

    private ReportData loadData(LoginUser operator, NormalizedRequest request) {
        List<CaseReport> visibleCases = caseAccessService.visibleCases(operator);
        Set<Long> visibleCaseIds = new HashSet<>();
        for (CaseReport report : visibleCases) {
            visibleCaseIds.add(report.getId());
        }
        return switch (request.kind()) {
            case CASE -> loadCaseData(operator, request.targetNo(), visibleCaseIds);
            case BATCH -> loadBatchData(request.targetNo(), visibleCases, visibleCaseIds);
            case CHAIN -> loadChainData(operator, request.targetNo(), visibleCaseIds);
            case OVERVIEW -> loadOverviewData(visibleCases, visibleCaseIds);
        };
    }

    private ReportData loadCaseData(LoginUser operator, String caseNo, Set<Long> visibleCaseIds) {
        CaseReport report = caseReportMapper.selectOne(
                Wrappers.<CaseReport>lambdaQuery().eq(CaseReport::getCaseNo, caseNo)
        );
        if (report == null) {
            throw new ReportException(ReportException.TARGET_NOT_FOUND, "目标不存在");
        }
        if (!visibleCaseIds.contains(report.getId())) {
            throw new AuthException(AuthException.FORBIDDEN, "无权限");
        }
        Set<Long> caseIds = Set.of(report.getId());
        return new ReportData(
                List.of(report), candidatesFor(caseIds, visibleCaseIds),
                confirmedFor(caseIds, visibleCaseIds), null
        );
    }

    private ReportData loadBatchData(
            String batchNo, List<CaseReport> visibleCases, Set<Long> visibleCaseIds
    ) {
        ImportBatch batch = importBatchMapper.selectOne(
                Wrappers.<ImportBatch>lambdaQuery().eq(ImportBatch::getBatchNo, batchNo)
        );
        if (batch == null) {
            throw new ReportException(ReportException.TARGET_NOT_FOUND, "目标不存在");
        }
        List<CaseReport> cases = visibleCases.stream()
                .filter(report -> Objects.equals(report.getImportBatchId(), batch.getId()))
                .toList();
        if (cases.isEmpty()) {
            throw new AuthException(AuthException.FORBIDDEN, "无权限");
        }
        Set<Long> caseIds = new HashSet<>();
        cases.forEach(report -> caseIds.add(report.getId()));
        return new ReportData(
                cases, candidatesFor(caseIds, visibleCaseIds), confirmedFor(caseIds, visibleCaseIds), batch
        );
    }

    private ReportData loadChainData(LoginUser operator, String targetNo, Set<Long> visibleCaseIds) {
        CandidateLink candidate = candidateLinkMapper.selectOne(
                Wrappers.<CandidateLink>lambdaQuery().eq(CandidateLink::getCandidateNo, targetNo)
        );
        if (candidate != null) {
            if (!visibleCaseIds.contains(candidate.getTargetCaseId())
                    || (candidate.getSourceCaseId() != null
                    && !visibleCaseIds.contains(candidate.getSourceCaseId()))) {
                throw new AuthException(AuthException.FORBIDDEN, "无权限");
            }
            Set<Long> caseIds = new HashSet<>();
            caseIds.add(candidate.getTargetCaseId());
            if (candidate.getSourceCaseId() != null) {
                caseIds.add(candidate.getSourceCaseId());
            }
            List<ConfirmedLink> confirmed = confirmedLinkMapper.selectList(
                    Wrappers.<ConfirmedLink>lambdaQuery()
                            .eq(ConfirmedLink::getStatus, "ACTIVE")
                            .eq(ConfirmedLink::getSourceCandidateId, candidate.getId())
            );
            List<CaseReport> cases = visibleCases(visibleCaseIds, caseIds);
            return new ReportData(cases, List.of(candidate), confirmed, null);
        }

        ConfirmedLink confirmed = confirmedLinkMapper.selectOne(
                Wrappers.<ConfirmedLink>lambdaQuery().eq(ConfirmedLink::getLinkNo, targetNo)
        );
        if (confirmed == null) {
            throw new ReportException(ReportException.TARGET_NOT_FOUND, "目标不存在");
        }
        Set<Long> caseIds = new HashSet<>();
        caseIds.add(confirmed.getTargetCaseId());
        if (confirmed.getSourceCaseId() != null) {
            caseIds.add(confirmed.getSourceCaseId());
        }
        if (!visibleCaseIds.containsAll(caseIds)) {
            throw new AuthException(AuthException.FORBIDDEN, "无权限");
        }
        CandidateLink sourceCandidate = confirmed.getSourceCandidateId() == null
                ? null : candidateLinkMapper.selectById(confirmed.getSourceCandidateId());
        return new ReportData(
                visibleCases(visibleCaseIds, caseIds),
                sourceCandidate == null ? List.of() : List.of(sourceCandidate),
                List.of(confirmed), null
        );
    }

    private ReportData loadOverviewData(
            List<CaseReport> visibleCases, Set<Long> visibleCaseIds
    ) {
        return new ReportData(
                visibleCases,
                candidatesFor(visibleCaseIds, visibleCaseIds),
                confirmedFor(visibleCaseIds, visibleCaseIds), null
        );
    }

    private List<CaseReport> visibleCases(Set<Long> visibleIds, Set<Long> wantedIds) {
        List<CaseReport> result = new ArrayList<>();
        for (Long id : wantedIds) {
            if (visibleIds.contains(id)) {
                CaseReport report = caseReportMapper.selectById(id);
                if (report != null) {
                    result.add(report);
                }
            }
        }
        result.sort((a, b) -> a.getCaseNo().compareTo(b.getCaseNo()));
        return result;
    }

    private List<CandidateLink> candidatesFor(Set<Long> caseIds, Set<Long> visibleCaseIds) {
        return candidateLinkMapper.selectList(null).stream()
                .filter(link -> caseIds.contains(link.getTargetCaseId())
                        || (link.getSourceCaseId() != null && caseIds.contains(link.getSourceCaseId())))
                .filter(link -> visibleCaseIds.contains(link.getTargetCaseId())
                        && (link.getSourceCaseId() == null
                        || visibleCaseIds.contains(link.getSourceCaseId())))
                .sorted((a, b) -> Long.compare(a.getId(), b.getId()))
                .toList();
    }

    private List<ConfirmedLink> confirmedFor(Set<Long> caseIds, Set<Long> visibleCaseIds) {
        return confirmedLinkMapper.selectList(
                        Wrappers.<ConfirmedLink>lambdaQuery().eq(ConfirmedLink::getStatus, "ACTIVE")
                ).stream()
                .filter(link -> caseIds.contains(link.getTargetCaseId())
                        || (link.getSourceCaseId() != null && caseIds.contains(link.getSourceCaseId())))
                .filter(link -> visibleCaseIds.contains(link.getTargetCaseId())
                        && (link.getSourceCaseId() == null
                        || visibleCaseIds.contains(link.getSourceCaseId())))
                .sorted((a, b) -> Long.compare(a.getId(), b.getId()))
                .toList();
    }

    private ReportDocument buildDocument(
            NormalizedRequest request,
            ReportData data,
            String reportNo,
            LoginUser operator,
            LocalDateTime generatedAt
    ) {
        List<String> summary = new ArrayList<>();
        summary.add("报告编号：" + reportNo);
        summary.add("报告类型：" + request.kind().name());
        if (request.targetNo() != null) {
            summary.add("目标编号：" + request.targetNo());
        }
        summary.add("导出格式：" + request.format());
        summary.add("生成人：" + operator.getUsername());
        summary.add("生成时间：" + generatedAt);
        summary.add("说明：本报告按当前用户数据范围只读生成；候选链未经专家终审不视为正式结论。");
        if (data.batch() != null) {
            summary.add("导入批次：" + data.batch().getBatchNo()
                    + "；病种：" + data.batch().getDiseaseCode()
                    + "；状态：" + data.batch().getStatus()
                    + "；总行数：" + data.batch().getTotalRows()
                    + "；成功行数：" + data.batch().getSuccessRows()
                    + "；错误行数：" + data.batch().getErrorRows());
        }

        Set<Long> caseIds = new HashSet<>();
        data.cases().forEach(report -> caseIds.add(report.getId()));
        Map<Long, String> caseNos = new HashMap<>();
        data.cases().forEach(report -> caseNos.put(report.getId(), report.getCaseNo()));
        Map<Long, String> personCodes = personCodes(data.cases());
        Map<Long, String> venueCodes = venueCodes(data.candidates(), data.confirmed());
        List<ReviewRecord> reviews = reviewRecords(data);
        Map<Long, CandidateLink> allCandidates = new HashMap<>();
        for (CandidateLink candidate : data.candidates()) {
            allCandidates.put(candidate.getId(), candidate);
        }
        for (ConfirmedLink link : data.confirmed()) {
            if (link.getSourceCandidateId() != null
                    && !allCandidates.containsKey(link.getSourceCandidateId())) {
                CandidateLink candidate = candidateLinkMapper.selectById(link.getSourceCandidateId());
                if (candidate != null) {
                    allCandidates.put(candidate.getId(), candidate);
                }
            }
        }

        List<ReportDocument.ReportSection> sections = new ArrayList<>();
        sections.add(new ReportDocument.ReportSection(
                "病例摘要",
                List.of("caseNo", "personCode", "caseType", "clinicalSeverity", "onsetAt",
                        "diagnosisAt", "currentStatus", "regionCode", "dataStatus"),
                data.cases().stream().map(report -> List.of(
                        value(report.getCaseNo()), value(personCodes.get(report.getPersonId())),
                        value(report.getCaseType()), value(report.getClinicalSeverity()),
                        value(report.getOnsetAt()), value(report.getDiagnosisAt()),
                        value(report.getCurrentStatus()), value(report.getRegionCode()),
                        value(report.getDataStatus())
                )).toList()
        ));
        sections.add(new ReportDocument.ReportSection(
                "候选传播链",
                List.of("candidateNo", "sourceCaseNo", "targetCaseNo", "relationType", "riskLevel",
                        "status", "suggestedGeneration", "exposureStart", "exposureEnd",
                        "venueCode", "evidenceJson", "ruleHitsJson", "counterEvidenceJson", "modelReason"),
                data.candidates().stream().map(candidate -> List.of(
                        value(candidate.getCandidateNo()), value(caseNos.get(candidate.getSourceCaseId())),
                        value(caseNos.get(candidate.getTargetCaseId())), value(candidate.getRelationType()),
                        value(candidate.getRiskLevel()), value(candidate.getStatus()),
                        value(candidate.getSuggestedGeneration()), value(candidate.getExposureStart()),
                        value(candidate.getExposureEnd()), value(venueCodes.get(candidate.getVenueId())),
                        abbreviate(candidate.getEvidenceJson()), abbreviate(candidate.getRuleHitsJson()),
                        abbreviate(candidate.getCounterEvidenceJson()), abbreviate(candidate.getModelReason())
                )).toList()
        ));
        sections.add(new ReportDocument.ReportSection(
                "正式传播链（ACTIVE）",
                List.of("linkNo", "sourceCaseNo", "targetCaseNo", "relationType", "generation",
                        "finalRiskLevel", "status", "exposureStart", "exposureEnd", "venueCode",
                        "evidenceSummary", "sourceCandidateNo"),
                data.confirmed().stream().map(link -> List.of(
                        value(link.getLinkNo()), value(caseNos.get(link.getSourceCaseId())),
                        value(caseNos.get(link.getTargetCaseId())), value(link.getRelationType()),
                        value(link.getGeneration()), value(link.getFinalRiskLevel()),
                        value(link.getStatus()), value(link.getExposureStart()), value(link.getExposureEnd()),
                        value(venueCodes.get(link.getVenueId())), abbreviate(link.getEvidenceSummary()),
                        value(allCandidates.get(link.getSourceCandidateId()) == null
                                ? null : allCandidates.get(link.getSourceCandidateId()).getCandidateNo())
                )).toList()
        ));
        sections.add(new ReportDocument.ReportSection(
                "复核与审批记录",
                List.of("reviewId", "candidateNo", "stage", "action", "reviewerId", "result", "comment", "createdAt"),
                reviews.stream().map(record -> List.of(
                        value(record.getId()),
                        value(allCandidates.get(record.getObjectId()) == null
                                ? null : allCandidates.get(record.getObjectId()).getCandidateNo()),
                        value(record.getStage()), value(record.getAction()),
                        value(record.getReviewerId()), value(record.getResult()),
                        abbreviate(record.getComment()), value(record.getCreatedAt())
                )).toList()
        ));
        List<SourceFile> files = sourceFiles(data, caseIds);
        if (!files.isEmpty()) {
            sections.add(new ReportDocument.ReportSection(
                    "来源文件",
                    List.of("fileId", "sourceType", "originalName", "sha256", "parseStatus"),
                    files.stream().map(file -> List.of(
                            value(file.getId()), value(file.getSourceType()),
                            value(file.getOriginalName()), value(file.getSha256()),
                            value(file.getParseStatus())
                    )).toList()
            ));
        }
        String title = "流调传播链研判报告 - " + request.kind().name()
                + (request.targetNo() == null ? "" : " - " + request.targetNo());
        return new ReportDocument(title, summary, sections);
    }

    private Map<Long, String> personCodes(List<CaseReport> cases) {
        Set<Long> personIds = new HashSet<>();
        cases.forEach(report -> {
            if (report.getPersonId() != null) {
                personIds.add(report.getPersonId());
            }
        });
        Map<Long, String> codes = new HashMap<>();
        if (!personIds.isEmpty()) {
            for (Person person : personMapper.selectBatchIds(personIds)) {
                codes.put(person.getId(), person.getPersonCode());
            }
        }
        return codes;
    }

    private Map<Long, String> venueCodes(
            List<CandidateLink> candidates, List<ConfirmedLink> confirmed
    ) {
        Set<Long> venueIds = new HashSet<>();
        candidates.forEach(candidate -> {
            if (candidate.getVenueId() != null) {
                venueIds.add(candidate.getVenueId());
            }
        });
        confirmed.forEach(link -> {
            if (link.getVenueId() != null) {
                venueIds.add(link.getVenueId());
            }
        });
        Map<Long, String> codes = new HashMap<>();
        if (!venueIds.isEmpty()) {
            for (Venue venue : venueMapper.selectBatchIds(venueIds)) {
                codes.put(venue.getId(), venue.getVenueCode());
            }
        }
        return codes;
    }

    private List<ReviewRecord> reviewRecords(ReportData data) {
        Set<Long> ids = new HashSet<>();
        data.candidates().forEach(candidate -> ids.add(candidate.getId()));
        data.confirmed().forEach(link -> {
            if (link.getSourceCandidateId() != null) {
                ids.add(link.getSourceCandidateId());
            }
        });
        if (ids.isEmpty()) {
            return List.of();
        }
        return reviewRecordMapper.selectList(
                Wrappers.<ReviewRecord>lambdaQuery()
                        .eq(ReviewRecord::getObjectType, "CANDIDATE_LINK")
                        .in(ReviewRecord::getObjectId, ids)
                        .orderByAsc(ReviewRecord::getId)
        );
    }

    private List<SourceFile> sourceFiles(ReportData data, Set<Long> caseIds) {
        if (data.batch() != null) {
            return sourceFileMapper.selectList(
                    Wrappers.<SourceFile>lambdaQuery()
                            .eq(SourceFile::getBatchId, data.batch().getId())
                            .orderByAsc(SourceFile::getId)
            );
        }
        Set<Long> fileIds = new HashSet<>();
        for (CaseReport report : data.cases()) {
            if (report.getSourceFileId() != null) {
                fileIds.add(report.getSourceFileId());
            }
        }
        if (fileIds.isEmpty()) {
            return List.of();
        }
        return sourceFileMapper.selectList(
                Wrappers.<SourceFile>lambdaQuery().in(SourceFile::getId, fileIds)
        );
    }

    private NormalizedRequest normalize(ReportExportRequest request) {
        if (request == null || request.reportType() == null || request.format() == null) {
            throw invalid();
        }
        ReportKind kind = switch (request.reportType().trim().toUpperCase(Locale.ROOT)) {
            case "CASE", "CASE_REPORT" -> ReportKind.CASE;
            case "BATCH", "BATCH_REPORT" -> ReportKind.BATCH;
            case "CHAIN", "CHAIN_REPORT" -> ReportKind.CHAIN;
            case "OVERVIEW", "OVERVIEW_REPORT", "SUMMARY", "SUMMARY_REPORT" -> ReportKind.OVERVIEW;
            default -> throw invalid();
        };
        String format = request.format().trim().toUpperCase(Locale.ROOT);
        if (!REPORT_FORMATS.contains(format)) {
            throw invalid();
        }
        String targetNo = request.targetNo() == null ? null : request.targetNo().trim();
        if (targetNo != null && targetNo.isEmpty()) {
            targetNo = null;
        }
        if (targetNo != null && targetNo.length() > 64) {
            throw invalid();
        }
        if (kind != ReportKind.OVERVIEW && targetNo == null) {
            throw invalid();
        }
        return new NormalizedRequest(kind, targetNo, format);
    }

    private String newReportNo(LocalDateTime now) {
        return "RPT-" + now.format(DateTimeFormatter.ofPattern("yyyyMMddHHmmss"))
                + "-" + UUID.randomUUID().toString().replace("-", "").substring(0, 8).toUpperCase();
    }

    private String extension(String format) {
        return switch (format) {
            case "WORD" -> ".docx";
            case "PDF" -> ".pdf";
            case "EXCEL" -> ".xlsx";
            default -> throw invalid();
        };
    }

    private String value(Object value) {
        return value == null ? "" : String.valueOf(value);
    }

    private String abbreviate(String value) {
        if (value == null) {
            return "";
        }
        return value.length() <= 500 ? value : value.substring(0, 500) + "...";
    }

    private void deleteQuietly(Path path) {
        if (path == null) {
            return;
        }
        try {
            Files.deleteIfExists(path);
        } catch (IOException exception) {
            log.warn("Could not delete partial report file: {}", path, exception);
        }
    }

    private ReportException invalid() {
        return new ReportException(ReportException.INVALID_PARAM, "参数错误");
    }

    private enum ReportKind {
        CASE, BATCH, CHAIN, OVERVIEW
    }

    private record NormalizedRequest(ReportKind kind, String targetNo, String format) {
    }

    private record ReportData(
            List<CaseReport> cases,
            List<CandidateLink> candidates,
            List<ConfirmedLink> confirmed,
            ImportBatch batch
    ) {
    }
}
