-- How long the AI provider took on each call (ROB-618, under ROB-228 "Instrument the lag"): from the request leaving the
-- Worker or the table's object to its answer read in full, in milliseconds. That span is network I/O, so the Workers clock
-- moves across it and measures it truly (the clock stands still only while code computes).
--
-- Nullable: every row logged before this migration keeps NULL, and a call that never reached the provider has none to
-- give. Until this is applied, cloud/ai.mjs finds the column missing on each write and logs the row without it, so
-- nothing about a call depends on this file being applied first.
--
-- Numbered 0013: the next free number on origin/main at 2026-12-12 (0007 and 0008 are reserved for the engine lane).

ALTER TABLE ai_calls ADD COLUMN latency_ms INTEGER;
