CREATE TABLE IF NOT EXISTS sys_user (
    id BIGINT NOT NULL AUTO_INCREMENT,
    username VARCHAR(64) NOT NULL,
    password_hash VARCHAR(100) NOT NULL,
    real_name VARCHAR(64) NOT NULL,
    org_code VARCHAR(64) NOT NULL,
    region_code VARCHAR(32) NULL,
    phone_cipher VARCHAR(255) NULL,
    status VARCHAR(16) NOT NULL,
    last_login_at DATETIME NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uk_sys_user_username (username),
    KEY idx_sys_user_org (org_code),
    KEY idx_sys_user_region (region_code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS venue (
    id BIGINT NOT NULL AUTO_INCREMENT,
    venue_code VARCHAR(32) NOT NULL,
    venue_name VARCHAR(128) NULL,
    venue_type VARCHAR(32) NULL,
    address VARCHAR(255) NULL,
    indoor_outdoor VARCHAR(16) NULL,
    area_sqm DECIMAL(10,2) NULL,
    ventilation VARCHAR(32) NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uk_venue_venue_code (venue_code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS exposure_event (
    id BIGINT NOT NULL AUTO_INCREMENT,
    event_no VARCHAR(64) NOT NULL,
    venue_id BIGINT NULL,
    start_at DATETIME NULL,
    end_at DATETIME NULL,
    description VARCHAR(500) NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uk_exposure_event_event_no (event_no),
    KEY idx_exposure_event_venue (venue_id),
    CONSTRAINT fk_exposure_event_venue
        FOREIGN KEY (venue_id) REFERENCES venue (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS review_record (
    id BIGINT NOT NULL AUTO_INCREMENT,
    object_type VARCHAR(24) NOT NULL,
    object_id BIGINT NOT NULL,
    stage VARCHAR(16) NOT NULL,
    action VARCHAR(24) NOT NULL,
    reviewer_id BIGINT NOT NULL,
    comment VARCHAR(500) NULL,
    before_json JSON NULL,
    after_json JSON NULL,
    result VARCHAR(16) NOT NULL DEFAULT 'SUCCESS',
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    KEY idx_review_record_object (object_type, object_id),
    KEY idx_review_record_stage_action (stage, action),
    KEY idx_review_record_reviewer (reviewer_id),
    CONSTRAINT fk_review_record_reviewer
        FOREIGN KEY (reviewer_id) REFERENCES sys_user (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS user_permission (
    id BIGINT NOT NULL AUTO_INCREMENT,
    user_id BIGINT NOT NULL,
    role_code VARCHAR(32) NOT NULL,
    permission_code VARCHAR(64) NOT NULL,
    data_scope VARCHAR(255) NULL,
    granted_by BIGINT NOT NULL,
    granted_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    status VARCHAR(16) NOT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uk_user_permission_code (user_id, permission_code),
    KEY idx_user_permission_user_status (user_id, status),
    CONSTRAINT fk_user_permission_user
        FOREIGN KEY (user_id) REFERENCES sys_user (id),
    CONSTRAINT fk_user_permission_granted_by
        FOREIGN KEY (granted_by) REFERENCES sys_user (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS audit_log (
    id BIGINT NOT NULL AUTO_INCREMENT,
    user_id BIGINT NULL,
    username VARCHAR(64) NULL,
    module VARCHAR(32) NOT NULL,
    action VARCHAR(64) NOT NULL,
    object_type VARCHAR(32) NOT NULL,
    object_id VARCHAR(64) NULL,
    before_json JSON NULL,
    after_json JSON NULL,
    result VARCHAR(16) NOT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    KEY idx_audit_log_user (user_id),
    KEY idx_audit_log_module_action (module, action),
    KEY idx_audit_log_created_at (created_at),
    CONSTRAINT fk_audit_log_user
        FOREIGN KEY (user_id) REFERENCES sys_user (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS import_batch (
    id BIGINT NOT NULL AUTO_INCREMENT,
    batch_no VARCHAR(64) NOT NULL,
    source_org VARCHAR(128) NOT NULL,
    disease_code VARCHAR(32) NOT NULL,
    data_date DATE NULL,
    file_count INT NOT NULL,
    total_rows INT NOT NULL,
    success_rows INT NOT NULL,
    error_rows INT NOT NULL,
    status VARCHAR(24) NOT NULL,
    error_file_path VARCHAR(500) NULL,
    uploaded_by BIGINT NOT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uk_import_batch_batch_no (batch_no),
    KEY idx_import_batch_status (status),
    KEY idx_import_batch_uploaded_by (uploaded_by),
    CONSTRAINT fk_import_batch_uploaded_by
        FOREIGN KEY (uploaded_by) REFERENCES sys_user (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS source_file (
    id BIGINT NOT NULL AUTO_INCREMENT,
    batch_id BIGINT NOT NULL,
    source_type VARCHAR(16) NOT NULL,
    original_name VARCHAR(255) NOT NULL,
    sha256 CHAR(64) NOT NULL,
    storage_path VARCHAR(500) NOT NULL,
    parse_status VARCHAR(24) NOT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uk_source_file_sha256 (sha256),
    KEY idx_source_file_batch_id (batch_id),
    CONSTRAINT fk_source_file_batch
        FOREIGN KEY (batch_id) REFERENCES import_batch (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS person (
    id BIGINT NOT NULL AUTO_INCREMENT,
    person_code VARCHAR(32) NOT NULL,
    name VARCHAR(64) NOT NULL,
    id_card_cipher VARCHAR(255) NULL,
    id_card_hash CHAR(64) NULL,
    phone_cipher VARCHAR(255) NULL,
    sex VARCHAR(8) NULL,
    birth_date DATE NULL,
    age INT NULL,
    address VARCHAR(255) NULL,
    region_code VARCHAR(32) NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uk_person_person_code (person_code),
    KEY idx_person_id_card_hash (id_card_hash)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS case_report (
    id BIGINT NOT NULL AUTO_INCREMENT,
    case_no VARCHAR(32) NOT NULL,
    person_id BIGINT NOT NULL,
    case_type VARCHAR(24) NOT NULL,
    clinical_severity VARCHAR(24) NULL,
    onset_at DATETIME NULL,
    consult_at DATETIME NULL,
    diagnosis_at DATETIME NULL,
    report_at DATETIME NULL,
    isolation_start_at DATETIME NULL,
    current_status VARCHAR(24) NULL,
    vaccine_doses INT NULL,
    region_code VARCHAR(32) NULL,
    source_file_id BIGINT NULL,
    import_batch_id BIGINT NULL,
    data_status VARCHAR(16) NOT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uk_case_report_case_no (case_no),
    KEY idx_case_report_person_id (person_id),
    KEY idx_case_report_region_status (region_code, data_status),
    KEY idx_case_report_onset_at (onset_at),
    CONSTRAINT fk_case_report_person
        FOREIGN KEY (person_id) REFERENCES person (id),
    CONSTRAINT fk_case_report_source_file
        FOREIGN KEY (source_file_id) REFERENCES source_file (id),
    CONSTRAINT fk_case_report_import_batch
        FOREIGN KEY (import_batch_id) REFERENCES import_batch (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS candidate_link (
    id BIGINT NOT NULL AUTO_INCREMENT,
    task_id BIGINT NOT NULL,
    candidate_no VARCHAR(64) NOT NULL,
    source_case_id BIGINT NULL,
    target_case_id BIGINT NOT NULL,
    relation_type VARCHAR(24) NOT NULL,
    risk_level VARCHAR(24) NOT NULL,
    risk_score DECIMAL(5,2) NULL,
    suggested_generation INT NULL,
    exposure_start DATETIME NULL,
    exposure_end DATETIME NULL,
    venue_id BIGINT NULL,
    evidence_json JSON NOT NULL,
    rule_hits_json JSON NULL,
    counter_evidence_json JSON NULL,
    model_reason TEXT NULL,
    model_confidence DECIMAL(5,2) NULL,
    status VARCHAR(24) NOT NULL,
    version_no INT NOT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uk_candidate_link_candidate_no (candidate_no),
    KEY idx_candidate_link_source (source_case_id),
    KEY idx_candidate_link_target (target_case_id),
    KEY idx_candidate_link_status (status),
    CONSTRAINT fk_candidate_link_source_case
        FOREIGN KEY (source_case_id) REFERENCES case_report (id),
    CONSTRAINT fk_candidate_link_target_case
        FOREIGN KEY (target_case_id) REFERENCES case_report (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS confirmed_link (
    id BIGINT NOT NULL AUTO_INCREMENT,
    link_no VARCHAR(64) NOT NULL,
    source_case_id BIGINT NULL,
    target_case_id BIGINT NOT NULL,
    exposure_event_id BIGINT NULL,
    relation_type VARCHAR(24) NOT NULL,
    generation INT NOT NULL,
    exposure_start DATETIME NULL,
    exposure_end DATETIME NULL,
    venue_id BIGINT NULL,
    contact_mode VARCHAR(24) NULL,
    duration_minutes INT NULL,
    final_risk_level VARCHAR(16) NOT NULL,
    evidence_summary VARCHAR(1000) NULL,
    source_candidate_id BIGINT NOT NULL,
    confirmed_by BIGINT NOT NULL,
    expert_approved_by BIGINT NOT NULL,
    confirmed_at DATETIME NOT NULL,
    version_no INT NOT NULL,
    status VARCHAR(16) NOT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uk_confirmed_link_link_no (link_no),
    UNIQUE KEY uk_confirmed_link_source_candidate (source_candidate_id),
    KEY idx_confirmed_link_source (source_case_id),
    KEY idx_confirmed_link_target (target_case_id),
    KEY idx_confirmed_link_status (status),
    CONSTRAINT fk_confirmed_link_source_case
        FOREIGN KEY (source_case_id) REFERENCES case_report (id),
    CONSTRAINT fk_confirmed_link_target_case
        FOREIGN KEY (target_case_id) REFERENCES case_report (id),
    CONSTRAINT fk_confirmed_link_source_candidate
        FOREIGN KEY (source_candidate_id) REFERENCES candidate_link (id),
    CONSTRAINT fk_confirmed_link_confirmed_by
        FOREIGN KEY (confirmed_by) REFERENCES sys_user (id),
    CONSTRAINT fk_confirmed_link_expert_approved_by
        FOREIGN KEY (expert_approved_by) REFERENCES sys_user (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS suspicion_item (
    id BIGINT NOT NULL AUTO_INCREMENT,
    suspicion_no VARCHAR(64) NOT NULL,
    task_id BIGINT NULL,
    candidate_link_id BIGINT NOT NULL,
    suspicion_type VARCHAR(32) NOT NULL,
    severity VARCHAR(16) NOT NULL,
    status VARCHAR(24) NOT NULL,
    description VARCHAR(1000) NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uk_suspicion_item_no (suspicion_no),
    KEY idx_suspicion_item_candidate (candidate_link_id),
    KEY idx_suspicion_item_status (status),
    CONSTRAINT fk_suspicion_item_candidate
        FOREIGN KEY (candidate_link_id) REFERENCES candidate_link (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS verification_task (
    id BIGINT NOT NULL AUTO_INCREMENT,
    task_no VARCHAR(64) NOT NULL,
    suspicion_id BIGINT NOT NULL,
    content VARCHAR(1000) NOT NULL,
    priority VARCHAR(16) NOT NULL,
    assignee_id BIGINT NOT NULL,
    due_date DATETIME NOT NULL,
    status VARCHAR(24) NOT NULL,
    feedback VARCHAR(1000) NULL,
    created_by BIGINT NOT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uk_verification_task_no (task_no),
    UNIQUE KEY uk_verification_task_suspicion (suspicion_id),
    KEY idx_verification_task_assignee_status (assignee_id, status),
    KEY idx_verification_task_due_date (due_date),
    CONSTRAINT fk_verification_task_suspicion
        FOREIGN KEY (suspicion_id) REFERENCES suspicion_item (id),
    CONSTRAINT fk_verification_task_assignee
        FOREIGN KEY (assignee_id) REFERENCES sys_user (id),
    CONSTRAINT fk_verification_task_created_by
        FOREIGN KEY (created_by) REFERENCES sys_user (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS task_notification (
    id BIGINT NOT NULL AUTO_INCREMENT,
    user_id BIGINT NOT NULL,
    task_id BIGINT NULL,
    notification_type VARCHAR(24) NOT NULL,
    title VARCHAR(200) NOT NULL,
    content VARCHAR(1000) NOT NULL,
    is_read TINYINT(1) NOT NULL DEFAULT 0,
    dedupe_key VARCHAR(128) NULL,
    read_at DATETIME NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uk_task_notification_dedupe (dedupe_key),
    KEY idx_task_notification_user_read (user_id, is_read, created_at),
    CONSTRAINT fk_task_notification_user
        FOREIGN KEY (user_id) REFERENCES sys_user (id),
    CONSTRAINT fk_task_notification_task
        FOREIGN KEY (task_id) REFERENCES verification_task (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS report_record (
    id BIGINT NOT NULL AUTO_INCREMENT,
    report_no VARCHAR(64) NOT NULL,
    report_type VARCHAR(32) NOT NULL,
    target_no VARCHAR(64) NULL,
    format VARCHAR(16) NOT NULL,
    file_path VARCHAR(500) NOT NULL,
    generated_by BIGINT NOT NULL,
    approved_by BIGINT NULL,
    status VARCHAR(24) NOT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uk_report_record_no (report_no),
    KEY idx_report_record_target (report_type, target_no, format),
    KEY idx_report_record_generated_by (generated_by),
    CONSTRAINT fk_report_record_generated_by
        FOREIGN KEY (generated_by) REFERENCES sys_user (id),
    CONSTRAINT fk_report_record_approved_by
        FOREIGN KEY (approved_by) REFERENCES sys_user (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS audit_event (
    event_id VARCHAR(64) NOT NULL,
    event_type VARCHAR(64) NOT NULL,
    audit_id BIGINT NOT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (event_id),
    UNIQUE KEY uk_audit_event_audit_id (audit_id),
    CONSTRAINT fk_audit_event_audit
        FOREIGN KEY (audit_id) REFERENCES audit_log (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- 前端任务工作区持久化：任务 JSON 保留候选链、审核字段、推送链等完整工作区状态。
CREATE TABLE IF NOT EXISTS workbench_task (
    id VARCHAR(64) NOT NULL,
    task_json LONGTEXT NOT NULL,
    created_by VARCHAR(64) NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS workbench_notification (
    id BIGINT NOT NULL AUTO_INCREMENT,
    role_key VARCHAR(64) NOT NULL,
    title VARCHAR(500) NOT NULL,
    content TEXT NULL,
    time_label VARCHAR(64) NULL,
    read_flag TINYINT NOT NULL DEFAULT 0,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    KEY idx_workbench_notification_role (role_key)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS workbench_task_file (
    id VARCHAR(64) NOT NULL,
    task_id VARCHAR(64) NOT NULL,
    file_name VARCHAR(500) NOT NULL,
    kind VARCHAR(16) NULL,
    label VARCHAR(255) NULL,
    content LONGBLOB NULL,
    size_bytes BIGINT NOT NULL DEFAULT 0,
    uploaded_by VARCHAR(64) NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    KEY idx_workbench_task_file_task (task_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
