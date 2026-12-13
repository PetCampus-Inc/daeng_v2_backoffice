import type { ResultSetHeader } from 'mysql2/promise';
import type { ServiceFixture } from './service-fixture.js';

const TABLES = [
  `CREATE TABLE IF NOT EXISTS report_case_history (
    id BIGINT NOT NULL AUTO_INCREMENT,
    case_id BIGINT NOT NULL,
    kind VARCHAR(20) NOT NULL,
    previous_status VARCHAR(20) NOT NULL,
    next_status VARCHAR(20) NOT NULL,
    action VARCHAR(20) NULL,
    violation_reason VARCHAR(50) NULL,
    memo VARCHAR(500) NULL,
    handled_by_member_id BIGINT NULL,
    reopened_report_id BIGINT NULL,
    notified_reporter_count INT NULL,
    author_notified TINYINT(1) NULL,
    created_at DATETIME(6) NOT NULL,
    PRIMARY KEY (id)
  )`,
  `CREATE TABLE IF NOT EXISTS kindergarten_app_review (
    id BIGINT NOT NULL AUTO_INCREMENT,
    author_id BIGINT NULL,
    deleted_at DATETIME(6) NULL,
    removed_by_operator_at DATETIME(6) NULL,
    PRIMARY KEY (id)
  )`,
  `CREATE TABLE IF NOT EXISTS kindergarten_app_review_image (
    id BIGINT NOT NULL AUTO_INCREMENT,
    review_id BIGINT NOT NULL,
    s3_key VARCHAR(512) NOT NULL,
    display_order INT NOT NULL,
    PRIMARY KEY (id)
  )`,
  `CREATE TABLE IF NOT EXISTS kindergarten_app_review_report (
    id BIGINT NOT NULL AUTO_INCREMENT,
    review_id BIGINT NOT NULL,
    reporter_id BIGINT NULL,
    reason VARCHAR(50) NOT NULL,
    detail TEXT NULL,
    created_at DATETIME(6) NOT NULL,
    case_id BIGINT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'RECEIVED',
    handled_history_id BIGINT NULL,
    PRIMARY KEY (id)
  )`,
  `CREATE TABLE IF NOT EXISTS neighbor_report (
    id BIGINT NOT NULL AUTO_INCREMENT,
    reporter_user_id BIGINT NULL,
    reported_user_id BIGINT NULL,
    target VARCHAR(20) NOT NULL,
    reason_code VARCHAR(40) NOT NULL,
    detail VARCHAR(1000) NULL,
    snapshot_pet_name VARCHAR(100) NOT NULL,
    snapshot_pet_image VARCHAR(500) NULL,
    snapshot_bubble VARCHAR(60) NULL,
    status VARCHAR(20) NOT NULL,
    created_at DATETIME(6) NOT NULL,
    handled_at DATETIME(6) NULL,
    handled_by_member_id BIGINT NULL,
    reported_bubble_id BIGINT NULL,
    reported_pet_id BIGINT NULL,
    case_id BIGINT NULL,
    handled_history_id BIGINT NULL,
    PRIMARY KEY (id)
  )`,
  `CREATE TABLE IF NOT EXISTS neighbor_bubble (
    id BIGINT NOT NULL AUTO_INCREMENT,
    user_id BIGINT NOT NULL,
    content VARCHAR(60) NOT NULL,
    created_at DATETIME(6) NOT NULL,
    expires_at DATETIME(6) NOT NULL,
    PRIMARY KEY (id),
    UNIQUE KEY uk_neighbor_bubble_user (user_id)
  )`,
  `CREATE TABLE IF NOT EXISTS neighbor_exposure (
    id BIGINT NOT NULL AUTO_INCREMENT,
    user_id BIGINT NOT NULL,
    enabled TINYINT(1) NOT NULL DEFAULT 0,
    hidden_by_operator_at DATETIME(6) NULL,
    PRIMARY KEY (id),
    UNIQUE KEY uk_neighbor_exposure_user (user_id)
  )`,
  `CREATE TABLE IF NOT EXISTS pet (
    id BIGINT NOT NULL AUTO_INCREMENT,
    user_id BIGINT NOT NULL,
    removed_at DATETIME(6) NULL,
    PRIMARY KEY (id)
  )`,
];

const ADDED_COLUMNS = [
  'pet ADD COLUMN profile_image VARCHAR(500) NULL',
  'pet ADD COLUMN name VARCHAR(100) NULL',
  'pet ADD COLUMN name_image_changed_at DATETIME(6) NULL',
  'kindergarten_app_review ADD COLUMN updated_at DATETIME(6) NULL',
  'kindergarten_app_review ADD COLUMN rating INT NULL',
  'kindergarten_app_review ADD COLUMN content TEXT NULL',
  'report_case_history ADD COLUMN no_action_reason VARCHAR(30) NULL',
];

type Values = Record<string, unknown>;

/** 신고 조회가 읽는 서비스(Java) DB 테이블을 시험용으로 만들고, 이 인스턴스가 만든 행만 지운다. */
export class ReportFixture {
  private readonly created: Array<[table: string, id: number]> = [];

  private constructor(private readonly service: ServiceFixture) {}

  static async create(service: ServiceFixture): Promise<ReportFixture> {
    for (const ddl of TABLES) await service.pool.query(ddl);
    for (const column of ADDED_COLUMNS) {
      await service.pool.query(`ALTER TABLE ${column}`).catch((error: { code?: string }) => {
        if (error.code !== 'ER_DUP_FIELDNAME') throw error;
      });
    }
    return new ReportFixture(service);
  }

  async insert(table: string, values: Values): Promise<number> {
    const [result] = await this.service.pool.query<ResultSetHeader>('INSERT INTO ?? SET ?', [table, values]);
    this.created.push([table, result.insertId]);
    return result.insertId;
  }

  async update(table: string, id: number, values: Values): Promise<void> {
    await this.service.pool.query('UPDATE ?? SET ? WHERE id = ?', [table, values, id]);
  }

  async remove(table: string, id: number): Promise<void> {
    await this.service.pool.query('DELETE FROM ?? WHERE id = ?', [table, id]);
  }

  async clean(): Promise<void> {
    for (const [table, id] of this.created.reverse()) await this.remove(table, id);
  }
}
