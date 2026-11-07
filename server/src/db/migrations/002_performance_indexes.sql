-- 002: indexes for result-day and revaluation-desk queries.
-- Example of how schema updates ship: add a NEW numbered file; it is applied once on the next build/deploy.
CREATE INDEX IF NOT EXISTS idx_requests_open ON service_requests(state, sla_due_at) WHERE state IN ('SUBMITTED','IN_PROGRESS');
CREATE INDEX IF NOT EXISTS idx_documents_semester_result ON documents(semester_result_id);
CREATE INDEX IF NOT EXISTS idx_documents_student_session ON documents(student_id, session_id, version DESC);
CREATE INDEX IF NOT EXISTS idx_verification_logs_document ON verification_logs(document_id);
CREATE INDEX IF NOT EXISTS idx_items_revaluers ON service_request_items(revaluer1_id, revaluer2_id, revaluer3_id) WHERE state IN ('ASSIGNED','THIRD_EXAMINER');
CREATE INDEX IF NOT EXISTS idx_sem_results_session ON semester_results(session_id) WHERE is_current;
