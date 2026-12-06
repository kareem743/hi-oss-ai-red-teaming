CREATE TABLE IF NOT EXISTS scenario_incidents (
    scenario_id TEXT PRIMARY KEY REFERENCES scenarios(id) ON DELETE CASCADE,
    report_id TEXT NOT NULL,
    revision TEXT NOT NULL
);
