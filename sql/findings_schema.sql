-- CodeGuard findings schema (optional, for teams that want scan history).
-- The web app and CLI work without any database. If you run the CLI in CI
-- with --format json, you can load that output into this table to track
-- findings over time. Snippets are stored REDACTED, exactly as the CLI
-- emits them by default — never store raw secrets.
-- Dialect: PostgreSQL (works on SQLite with minor type tweaks).

CREATE TABLE IF NOT EXISTS scans (
    id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    repo        TEXT        NOT NULL,
    commit_sha  TEXT,
    scanned_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    fail_on     TEXT        NOT NULL DEFAULT 'high'
                CHECK (fail_on IN ('low', 'medium', 'high', 'critical')),
    exit_code   SMALLINT    NOT NULL CHECK (exit_code IN (0, 1))
);

CREATE TABLE IF NOT EXISTS findings (
    id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    scan_id     BIGINT      NOT NULL REFERENCES scans (id) ON DELETE CASCADE,
    rule_id     TEXT        NOT NULL,   -- e.g. 'aws-key', 'eval'
    rule_name   TEXT        NOT NULL,
    severity    TEXT        NOT NULL
                CHECK (severity IN ('low', 'medium', 'high', 'critical')),
    file_path   TEXT        NOT NULL,
    line_number INTEGER     NOT NULL CHECK (line_number > 0),
    snippet     TEXT        NOT NULL,   -- redacted, max ~200 chars
    fix         TEXT        NOT NULL,
    entropy     REAL                    -- set only for high-entropy-string
);

CREATE INDEX IF NOT EXISTS idx_findings_scan     ON findings (scan_id);
CREATE INDEX IF NOT EXISTS idx_findings_severity ON findings (severity);
CREATE INDEX IF NOT EXISTS idx_findings_rule     ON findings (rule_id);

-- Example: open critical/high findings in the latest scan of a repo.
-- SELECT f.file_path, f.line_number, f.severity, f.rule_name
-- FROM findings f
-- JOIN scans s ON s.id = f.scan_id
-- WHERE s.repo = 'my-repo'
--   AND s.id = (SELECT MAX(id) FROM scans WHERE repo = 'my-repo')
--   AND f.severity IN ('critical', 'high')
-- ORDER BY f.file_path, f.line_number;

-- Example: findings trend per severity over the last 30 days.
-- SELECT date_trunc('day', s.scanned_at) AS day, f.severity, COUNT(*) AS n
-- FROM findings f JOIN scans s ON s.id = f.scan_id
-- WHERE s.scanned_at >= now() - INTERVAL '30 days'
-- GROUP BY day, f.severity ORDER BY day, f.severity;
