package com.zhanghanwen.epidemicchain.task.service;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.zhanghanwen.epidemicchain.auth.security.LoginUser;
import com.zhanghanwen.epidemicchain.common.exception.TaskNoticeException;
import com.zhanghanwen.epidemicchain.task.dto.NotificationItem;
import com.zhanghanwen.epidemicchain.task.dto.NotificationListResponse;
import com.zhanghanwen.epidemicchain.task.entity.TaskNotification;
import com.zhanghanwen.epidemicchain.task.entity.VerificationTask;
import com.zhanghanwen.epidemicchain.task.mapper.TaskNotificationMapper;
import com.zhanghanwen.epidemicchain.task.mapper.VerificationTaskMapper;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.List;

/**
 * 模块14 通知处理器：站内待办、超时提醒。
 *
 * 通知落库到 task_notification（实现补表，文档只列出
 * suspicion_item、verification_task 两个主表）；dedupe_key 保证同一任务
 * 的待办通知和超时通知不会重复插入。
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class NotificationService {

    private static final int DEFAULT_PAGE_SIZE = 20;
    private static final int MAX_PAGE_SIZE = 100;

    private final TaskNotificationMapper taskNotificationMapper;
    private final VerificationTaskMapper verificationTaskMapper;

    public void createTaskAssignedNotification(VerificationTask task) {
        TaskNotification notification = new TaskNotification();
        notification.setUserId(task.getAssigneeId());
        notification.setTaskId(task.getId());
        notification.setNotificationType("TASK_ASSIGNED");
        notification.setTitle("核查任务待办：" + task.getTaskNo());
        notification.setContent(task.getContent() + "；截止时间（CST）：" + task.getDueDate());
        notification.setIsRead(false);
        notification.setDedupeKey("TASK_ASSIGNED:" + task.getId());
        taskNotificationMapper.insert(notification);
    }

    @Transactional
    public NotificationListResponse listNotifications(LoginUser user, int page, int size) {
        if (page < 1 || size < 1 || size > MAX_PAGE_SIZE) {
            throw new TaskNoticeException(TaskNoticeException.INVALID_PARAM, "参数错误");
        }
        try {
            refreshOverdueNotifications(user);
            LambdaQueryWrapper<TaskNotification> wrapper = Wrappers.<TaskNotification>lambdaQuery()
                    .eq(TaskNotification::getUserId, user.getId());
            long total = taskNotificationMapper.selectCount(wrapper);
            wrapper.orderByDesc(TaskNotification::getCreatedAt)
                    .orderByDesc(TaskNotification::getId);
            long offset = (long) (page - 1) * size;
            wrapper.last("LIMIT " + offset + ", " + size);
            List<TaskNotification> rows = total == 0
                    ? List.of() : taskNotificationMapper.selectList(wrapper);
            List<NotificationItem> items = rows.stream()
                    .map(row -> new NotificationItem(
                            row.getId(), row.getTitle(), row.getContent(),
                            Boolean.TRUE.equals(row.getIsRead()), row.getCreatedAt()
                    ))
                    .toList();
            log.info("Notification list: userId={} page={} size={} total={}",
                    user.getId(), page, size, total);
            return new NotificationListResponse(items, total);
        } catch (TaskNoticeException exception) {
            throw exception;
        } catch (RuntimeException exception) {
            log.error("Notification query failed: userId={}", user.getId(), exception);
            throw new TaskNoticeException(
                    TaskNoticeException.NOTIFICATION_QUERY_FAILED, "通知查询失败"
            );
        }
    }

    private void refreshOverdueNotifications(LoginUser user) {
        LocalDateTime now = LocalDateTime.now();
        List<VerificationTask> overdue = verificationTaskMapper.selectList(
                Wrappers.<VerificationTask>lambdaQuery()
                        .eq(VerificationTask::getAssigneeId, user.getId())
                        .lt(VerificationTask::getDueDate, now)
                        .notIn(VerificationTask::getStatus, "COMPLETED", "CANCELLED", "CLOSED")
        );
        for (VerificationTask task : overdue) {
            if (!"OVERDUE".equals(task.getStatus())) {
                verificationTaskMapper.update(
                        null,
                        Wrappers.<VerificationTask>update()
                                .eq("id", task.getId())
                                .ne("status", "COMPLETED")
                                .set("status", "OVERDUE")
                );
            }
            String dedupeKey = "TASK_OVERDUE:" + task.getId();
            Long exists = taskNotificationMapper.selectCount(
                    Wrappers.<TaskNotification>lambdaQuery()
                            .eq(TaskNotification::getDedupeKey, dedupeKey)
            );
            if (exists != null && exists > 0) {
                continue;
            }
            TaskNotification notification = new TaskNotification();
            notification.setUserId(task.getAssigneeId());
            notification.setTaskId(task.getId());
            notification.setNotificationType("TASK_OVERDUE");
            notification.setTitle("核查任务已超期：" + task.getTaskNo());
            notification.setContent("核查任务 " + task.getTaskNo()
                    + " 已超过截止时间 " + task.getDueDate() + "，请尽快处理。");
            notification.setIsRead(false);
            notification.setDedupeKey(dedupeKey);
            taskNotificationMapper.insert(notification);
        }
    }
}
