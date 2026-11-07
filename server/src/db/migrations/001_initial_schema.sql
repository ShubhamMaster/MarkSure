-- MarkSure initial schema
-- Every statement is idempotent (IF NOT EXISTS) so it is safe on blank or partially-created databases.

CREATE TABLE IF NOT EXISTS app_settings (
  key         TEXT PRIMARY KEY,
  value       JSONB NOT NULL,
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS departments (
  id          SERIAL PRIMARY KEY,
  code        TEXT NOT NULL UNIQUE,
  name        TEXT NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS users (
  id                    SERIAL PRIMARY KEY,
  username              TEXT NOT NULL UNIQUE,
  email                 TEXT,
  phone                 TEXT,
  full_name             TEXT NOT NULL,
  password_hash         TEXT NOT NULL,
  role                  TEXT NOT NULL CHECK (role IN ('ADMIN','COE','HOD','FACULTY','EXAMINER','STUDENT')),
  department_id         INT REFERENCES departments(id),
  is_active             BOOLEAN NOT NULL DEFAULT TRUE,
  failed_logins         INT NOT NULL DEFAULT 0,
  locked_until          TIMESTAMPTZ,
  last_login_at         TIMESTAMPTZ,
  created_at            TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS programmes (
  id                  SERIAL PRIMARY KEY,
  code                TEXT NOT NULL UNIQUE,
  name                TEXT NOT NULL,
  department_id       INT NOT NULL REFERENCES departments(id),
  level               TEXT NOT NULL DEFAULT 'UG',
  duration_semesters  INT NOT NULL DEFAULT 8,
  total_credits       INT NOT NULL DEFAULT 160,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Ordinance-as-Configuration: versioned JSON policies
CREATE TABLE IF NOT EXISTS policies (
  id              SERIAL PRIMARY KEY,
  code            TEXT NOT NULL,
  version         INT NOT NULL,
  name            TEXT NOT NULL,
  rules           JSONB NOT NULL,
  status          TEXT NOT NULL DEFAULT 'DRAFT' CHECK (status IN ('DRAFT','ACTIVE','RETIRED')),
  effective_from  DATE,
  created_by      INT REFERENCES users(id),
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (code, version)
);

CREATE TABLE IF NOT EXISTS schemes (
  id            SERIAL PRIMARY KEY,
  code          TEXT NOT NULL UNIQUE,
  name          TEXT NOT NULL,
  programme_id  INT NOT NULL REFERENCES programmes(id),
  policy_code   TEXT NOT NULL,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS courses (
  id               SERIAL PRIMARY KEY,
  code             TEXT NOT NULL UNIQUE,
  title            TEXT NOT NULL,
  credits          NUMERIC(4,1) NOT NULL CHECK (credits >= 0),
  course_type      TEXT NOT NULL DEFAULT 'THEORY' CHECK (course_type IN ('THEORY','PRACTICAL','PROJECT','AUDIT')),
  category         TEXT NOT NULL DEFAULT 'CORE',
  scheme_id        INT NOT NULL REFERENCES schemes(id),
  semester_no      INT NOT NULL,
  faculty_id       INT REFERENCES users(id),
  paper_questions  JSONB NOT NULL DEFAULT '[]'::jsonb,   -- [{ "q": "Q1", "max": 10, "co": "CO1" }]
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS assessment_components (
  id            SERIAL PRIMARY KEY,
  course_id     INT NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  code          TEXT NOT NULL,
  name          TEXT NOT NULL,
  max_marks     NUMERIC(6,2) NOT NULL CHECK (max_marks > 0),
  min_pass_pct  NUMERIC(5,2) NOT NULL DEFAULT 0,
  is_external   BOOLEAN NOT NULL DEFAULT FALSE,
  entry_mode    TEXT NOT NULL DEFAULT 'FACULTY' CHECK (entry_mode IN ('FACULTY','OSM')),
  sort_order    INT NOT NULL DEFAULT 0,
  UNIQUE (course_id, code)
);

CREATE TABLE IF NOT EXISTS students (
  id               SERIAL PRIMARY KEY,
  user_id          INT UNIQUE REFERENCES users(id),
  prn              TEXT NOT NULL UNIQUE,
  full_name        TEXT NOT NULL,
  mother_name      TEXT,
  dob              DATE,
  gender           TEXT,
  category         TEXT,
  email            TEXT,
  phone            TEXT,
  abc_id           TEXT,
  programme_id     INT NOT NULL REFERENCES programmes(id),
  scheme_id        INT NOT NULL REFERENCES schemes(id),
  admission_year   INT NOT NULL,
  current_semester INT NOT NULL DEFAULT 1,
  division         TEXT,
  status           TEXT NOT NULL DEFAULT 'ACTIVE',
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS exam_sessions (
  id                      SERIAL PRIMARY KEY,
  code                    TEXT NOT NULL UNIQUE,
  name                    TEXT NOT NULL,
  semester_no             INT NOT NULL,
  scheme_id               INT NOT NULL REFERENCES schemes(id),
  start_date              DATE NOT NULL,
  end_date                DATE,
  status                  TEXT NOT NULL DEFAULT 'MARKS_ENTRY'
                            CHECK (status IN ('SETUP','MARKS_ENTRY','PROCESSED','APPROVED','PUBLISHED')),
  published_at            TIMESTAMPTZ,
  photocopy_window_end    DATE,
  revaluation_window_end  DATE,
  created_at              TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS enrolments (
  id              SERIAL PRIMARY KEY,
  session_id      INT NOT NULL REFERENCES exam_sessions(id),
  student_id      INT NOT NULL REFERENCES students(id),
  course_id       INT NOT NULL REFERENCES courses(id),
  attempt_type    TEXT NOT NULL DEFAULT 'REGULAR' CHECK (attempt_type IN ('REGULAR','BACKLOG','IMPROVEMENT')),
  seat_no         TEXT,
  attendance_pct  NUMERIC(5,2),
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (session_id, student_id, course_id)
);
CREATE INDEX IF NOT EXISTS idx_enrolments_student ON enrolments(student_id);
CREATE INDEX IF NOT EXISTS idx_enrolments_session_course ON enrolments(session_id, course_id);

CREATE TABLE IF NOT EXISTS component_marks (
  id            SERIAL PRIMARY KEY,
  enrolment_id  INT NOT NULL REFERENCES enrolments(id) ON DELETE CASCADE,
  component_id  INT NOT NULL REFERENCES assessment_components(id),
  marks         NUMERIC(6,2) CHECK (marks IS NULL OR marks >= 0),
  is_absent     BOOLEAN NOT NULL DEFAULT FALSE,
  entered_by    INT REFERENCES users(id),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (enrolment_id, component_id)
);

-- Workflow state of a marks sheet (session x course x component)
CREATE TABLE IF NOT EXISTS marks_sheets (
  id            SERIAL PRIMARY KEY,
  session_id    INT NOT NULL REFERENCES exam_sessions(id),
  course_id     INT NOT NULL REFERENCES courses(id),
  component_id  INT NOT NULL REFERENCES assessment_components(id),
  state         TEXT NOT NULL DEFAULT 'DRAFT' CHECK (state IN ('DRAFT','SUBMITTED','LOCKED')),
  submitted_by  INT REFERENCES users(id),
  submitted_at  TIMESTAMPTZ,
  approved_by   INT REFERENCES users(id),
  approved_at   TIMESTAMPTZ,
  remarks       TEXT,
  UNIQUE (session_id, course_id, component_id)
);

-- Coded / masked answer scripts evaluated on screen (OSM)
CREATE TABLE IF NOT EXISTS answer_scripts (
  id              SERIAL PRIMARY KEY,
  enrolment_id    INT NOT NULL UNIQUE REFERENCES enrolments(id) ON DELETE CASCADE,
  component_id    INT NOT NULL REFERENCES assessment_components(id),
  barcode         TEXT NOT NULL UNIQUE,
  dummy_no        TEXT NOT NULL UNIQUE,
  examiner_id     INT REFERENCES users(id),
  question_marks  JSONB,
  total           NUMERIC(6,2),
  pages           INT NOT NULL DEFAULT 24,
  evaluated_at    TIMESTAMPTZ,
  duration_sec    INT
);
CREATE INDEX IF NOT EXISTS idx_scripts_examiner ON answer_scripts(examiner_id);

CREATE TABLE IF NOT EXISTS course_results (
  id              SERIAL PRIMARY KEY,
  enrolment_id    INT NOT NULL REFERENCES enrolments(id) ON DELETE CASCADE,
  version         INT NOT NULL DEFAULT 1,
  is_current      BOOLEAN NOT NULL DEFAULT TRUE,
  internal        NUMERIC(6,2),
  external        NUMERIC(6,2),
  raw_total       NUMERIC(6,2),
  grace           NUMERIC(6,2) NOT NULL DEFAULT 0,
  final_total     NUMERIC(6,2),
  max_total       NUMERIC(6,2),
  percentage      NUMERIC(6,2),
  grade           TEXT,
  grade_point     NUMERIC(4,2),
  credits         NUMERIC(4,1),
  credits_earned  NUMERIC(4,1),
  passed          BOOLEAN,
  status          TEXT NOT NULL,
  remarks         TEXT,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (enrolment_id, version)
);
CREATE INDEX IF NOT EXISTS idx_course_results_current ON course_results(enrolment_id) WHERE is_current;

CREATE TABLE IF NOT EXISTS semester_results (
  id                  SERIAL PRIMARY KEY,
  session_id          INT NOT NULL REFERENCES exam_sessions(id),
  student_id          INT NOT NULL REFERENCES students(id),
  semester_no         INT NOT NULL,
  version             INT NOT NULL DEFAULT 1,
  is_current          BOOLEAN NOT NULL DEFAULT TRUE,
  sgpa                NUMERIC(4,2),
  cgpa                NUMERIC(4,2),
  percentage          NUMERIC(5,2),
  credits_registered  NUMERIC(5,1),
  credits_earned      NUMERIC(5,1),
  total_grace         NUMERIC(6,2) NOT NULL DEFAULT 0,
  failed_courses      INT NOT NULL DEFAULT 0,
  result_status       TEXT NOT NULL,
  class_award         TEXT,
  publish_status      TEXT NOT NULL DEFAULT 'DRAFT' CHECK (publish_status IN ('DRAFT','APPROVED','PUBLISHED','WITHHELD')),
  policy_code         TEXT,
  policy_version      INT,
  change_reason       TEXT,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (session_id, student_id, version)
);
CREATE INDEX IF NOT EXISTS idx_sem_results_student ON semester_results(student_id) WHERE is_current;

CREATE TABLE IF NOT EXISTS processing_runs (
  id          SERIAL PRIMARY KEY,
  session_id  INT NOT NULL REFERENCES exam_sessions(id),
  run_by      INT REFERENCES users(id),
  policy_code TEXT,
  policy_version INT,
  summary     JSONB NOT NULL DEFAULT '{}'::jsonb,
  duration_ms INT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS anomaly_flags (
  id            SERIAL PRIMARY KEY,
  session_id    INT NOT NULL REFERENCES exam_sessions(id),
  run_id        INT REFERENCES processing_runs(id) ON DELETE SET NULL,
  check_code    TEXT NOT NULL,
  severity      TEXT NOT NULL CHECK (severity IN ('BLOCKER','WARNING','INFO')),
  entity        TEXT NOT NULL,
  entity_ref    TEXT,
  score         NUMERIC(8,3),
  message       TEXT NOT NULL,
  details       JSONB,
  resolution    TEXT,
  resolution_note TEXT,
  resolved_by   INT REFERENCES users(id),
  resolved_at   TIMESTAMPTZ,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_flags_session ON anomaly_flags(session_id);

CREATE TABLE IF NOT EXISTS approvals (
  id            SERIAL PRIMARY KEY,
  session_id    INT NOT NULL REFERENCES exam_sessions(id),
  action        TEXT NOT NULL,
  actor_id      INT REFERENCES users(id),
  comment       TEXT,
  snapshot_hash TEXT,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS payments (
  id           SERIAL PRIMARY KEY,
  payment_no   TEXT NOT NULL UNIQUE,
  student_id   INT NOT NULL REFERENCES students(id),
  purpose      TEXT NOT NULL,
  ref_id       INT,
  amount       NUMERIC(10,2) NOT NULL,
  status       TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING','SUCCESS','FAILED')),
  method       TEXT,
  gateway_ref  TEXT,
  paid_at      TIMESTAMPTZ,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS refunds (
  id          SERIAL PRIMARY KEY,
  payment_id  INT NOT NULL REFERENCES payments(id),
  item_id     INT,
  amount      NUMERIC(10,2) NOT NULL,
  reason      TEXT,
  status      TEXT NOT NULL DEFAULT 'PROCESSED',
  gateway_ref TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Post-result services (photocopy, re-totalling, revaluation, question-level revaluation)
CREATE TABLE IF NOT EXISTS service_requests (
  id           SERIAL PRIMARY KEY,
  request_no   TEXT NOT NULL UNIQUE,
  student_id   INT NOT NULL REFERENCES students(id),
  session_id   INT NOT NULL REFERENCES exam_sessions(id),
  type         TEXT NOT NULL CHECK (type IN ('PHOTOCOPY','RETOTAL','REVALUATION','QUESTION_REVAL')),
  state        TEXT NOT NULL DEFAULT 'PAYMENT_PENDING'
                 CHECK (state IN ('PAYMENT_PENDING','SUBMITTED','IN_PROGRESS','COMPLETED','CANCELLED')),
  amount       NUMERIC(10,2) NOT NULL DEFAULT 0,
  payment_id   INT REFERENCES payments(id),
  sla_due_at   TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_requests_student ON service_requests(student_id);

CREATE TABLE IF NOT EXISTS service_request_items (
  id               SERIAL PRIMARY KEY,
  request_id       INT NOT NULL REFERENCES service_requests(id) ON DELETE CASCADE,
  enrolment_id     INT NOT NULL REFERENCES enrolments(id),
  state            TEXT NOT NULL DEFAULT 'PENDING'
                     CHECK (state IN ('PENDING','COPY_ISSUED','ASSIGNED','THIRD_EXAMINER','DECIDED','CANCELLED')),
  questions        JSONB NOT NULL DEFAULT '[]'::jsonb,
  reason           TEXT,
  fee              NUMERIC(10,2) NOT NULL DEFAULT 0,
  original_marks   NUMERIC(6,2),
  max_marks        NUMERIC(6,2),
  revaluer1_id     INT REFERENCES users(id),
  reval1_marks     NUMERIC(6,2),
  reval1_questions JSONB,
  revaluer2_id     INT REFERENCES users(id),
  reval2_marks     NUMERIC(6,2),
  reval2_questions JSONB,
  revaluer3_id     INT REFERENCES users(id),
  reval3_marks     NUMERIC(6,2),
  reval3_questions JSONB,
  final_marks      NUMERIC(6,2),
  decision         TEXT,
  decision_note    TEXT,
  refund_eligible  BOOLEAN,
  decided_at       TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_items_request ON service_request_items(request_id);

CREATE TABLE IF NOT EXISTS service_request_events (
  id          SERIAL PRIMARY KEY,
  request_id  INT NOT NULL REFERENCES service_requests(id) ON DELETE CASCADE,
  item_id     INT,
  state       TEXT NOT NULL,
  note        TEXT,
  actor_id    INT REFERENCES users(id),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Signed, versioned, QR-verifiable documents
CREATE TABLE IF NOT EXISTS signing_keys (
  kid         TEXT PRIMARY KEY,
  algorithm   TEXT NOT NULL DEFAULT 'Ed25519',
  public_key  TEXT NOT NULL,
  active      BOOLEAN NOT NULL DEFAULT TRUE,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS documents (
  id                  SERIAL PRIMARY KEY,
  doc_no              TEXT NOT NULL UNIQUE,
  doc_type            TEXT NOT NULL,
  student_id          INT NOT NULL REFERENCES students(id),
  semester_result_id  INT REFERENCES semester_results(id),
  session_id          INT REFERENCES exam_sessions(id),
  version             INT NOT NULL DEFAULT 1,
  canonical           JSONB NOT NULL,
  doc_hash            TEXT NOT NULL,
  signature           TEXT NOT NULL,
  key_id              TEXT NOT NULL REFERENCES signing_keys(kid),
  status              TEXT NOT NULL DEFAULT 'VALID' CHECK (status IN ('VALID','SUPERSEDED','REVOKED')),
  superseded_by       INT REFERENCES documents(id),
  issued_at           TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_documents_student ON documents(student_id);

CREATE TABLE IF NOT EXISTS verification_logs (
  id          SERIAL PRIMARY KEY,
  document_id INT REFERENCES documents(id),
  doc_no      TEXT NOT NULL,
  result      TEXT NOT NULL,
  ip          TEXT,
  user_agent  TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS notifications (
  id          SERIAL PRIMARY KEY,
  user_id     INT NOT NULL REFERENCES users(id),
  title       TEXT NOT NULL,
  body        TEXT,
  link        TEXT,
  is_read     BOOLEAN NOT NULL DEFAULT FALSE,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id, is_read);

CREATE TABLE IF NOT EXISTS notices (
  id          SERIAL PRIMARY KEY,
  title       TEXT NOT NULL,
  body        TEXT NOT NULL,
  audience    TEXT NOT NULL DEFAULT 'ALL',
  created_by  INT REFERENCES users(id),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS grievances (
  id           SERIAL PRIMARY KEY,
  ticket_no    TEXT NOT NULL UNIQUE,
  student_id   INT NOT NULL REFERENCES students(id),
  category     TEXT NOT NULL,
  subject      TEXT NOT NULL,
  description  TEXT NOT NULL,
  status       TEXT NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN','IN_PROGRESS','RESOLVED','CLOSED')),
  response     TEXT,
  responded_by INT REFERENCES users(id),
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS risk_predictions (
  id             SERIAL PRIMARY KEY,
  session_id     INT NOT NULL REFERENCES exam_sessions(id),
  enrolment_id   INT NOT NULL REFERENCES enrolments(id) ON DELETE CASCADE,
  probability    NUMERIC(5,4) NOT NULL,
  risk_band      TEXT NOT NULL,
  factors        JSONB NOT NULL,
  model_version  TEXT NOT NULL,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (enrolment_id)
);

-- Hash-chained, append-only audit ledger
CREATE TABLE IF NOT EXISTS audit_ledger (
  id           BIGSERIAL PRIMARY KEY,
  ts           TIMESTAMPTZ NOT NULL,
  actor_id     INT,
  actor_role   TEXT,
  entity       TEXT NOT NULL,
  entity_id    TEXT,
  action       TEXT NOT NULL,
  before_data  JSONB,
  after_data   JSONB,
  reason       TEXT,
  ip           TEXT,
  prev_hash    TEXT NOT NULL,
  hash         TEXT NOT NULL UNIQUE
);
CREATE INDEX IF NOT EXISTS idx_audit_entity ON audit_ledger(entity, entity_id);

CREATE OR REPLACE FUNCTION audit_ledger_block_changes() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'audit_ledger is append-only: % is not allowed', TG_OP;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_audit_ledger_append_only ON audit_ledger;
CREATE TRIGGER trg_audit_ledger_append_only
  BEFORE UPDATE OR DELETE ON audit_ledger
  FOR EACH ROW EXECUTE FUNCTION audit_ledger_block_changes();
