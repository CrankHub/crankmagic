/* Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE. */

/* THE SECURITY SCANS, held to what ROB-573 decided (2026-12-03/04; .github/workflows/security.yml, .gitleaks.toml).
 * No network and no scanner here: this reads the two files and holds their shape, so a change that loosens a scan
 * fails a suite instead of passing quietly.
 *   1. When: exactly the Tests workflow's triggers -- a push to main, a pull request opened, pushed, reopened or marked
 *      ready, and by hand -- and never a draft (AGENTS.md, "CI is one run per PR"); a newer push cancels the scan.
 *   2. Pinned: every action by a 40-character commit SHA; gitleaks by version, its download checked against its
 *      published checksum; Semgrep by version.
 *   3. gitleaks blocks: it reads the commits of the range (--log-opts), with this repository's config, redacted, and
 *      nothing lets the job pass over its exit (no continue-on-error, no "|| true").
 *   4. Semgrep reports only, for its first month (Rob: "go with your recommendation on Semgrep"): it compares against
 *      the base (--baseline-commit) and has no --error. Switching it to blocking is adding --error and changing this
 *      check in the same PR.
 *   5. The allowlist is narrow: gitleaks' default rules extended, never replaced; an entry allows a MATCH, anchored at
 *      both ends, never a file, a path or a line. The known false positives fit it; real-looking secrets, and a real
 *      key on the same line as an allowed identifier, do not.
 */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";

let checks = 0;
const ok = (c, m) => { assert.ok(c, m); checks += 1; };
const eq = (a, b, m) => { assert.deepEqual(a, b, m); checks += 1; };

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const workflow = read(".github/workflows/security.yml");
const tests = read(".github/workflows/tests.yml");
const config = read(".gitleaks.toml");
/* A step's run block, by its name: the lines after `run: |` up to the next step. */
const step = (name) => {
  const at = workflow.indexOf(`- name: ${name}\n`);
  ok(at >= 0, `the workflow has its step "${name}"`);
  const rest = workflow.slice(at + 1);
  const next = rest.search(/\n {6}- (name|uses):/);
  return next < 0 ? rest : rest.slice(0, next);
};
const onBlock = (text) => text.slice(text.indexOf("\non:\n"), text.indexOf("\npermissions:"));

/* ---- 1. when ---- */
eq(onBlock(workflow), onBlock(tests), "the scans run on exactly the Tests workflow's triggers");
ok(/\n {4}if: github\.event_name != 'pull_request' \|\| !github\.event\.pull_request\.draft\n/.test(workflow), "never on a draft pull request");
ok(/cancel-in-progress: \$\{\{ github\.event_name == 'pull_request' \}\}/.test(workflow), "a newer push to a pull request cancels the scan it replaces");
ok(/\npermissions:\n {2}contents: read\n/.test(workflow), "the job reads the repository and writes nothing");
ok(/fetch-depth: 0/.test(workflow), "the whole history is fetched: the commits are read one by one");

/* ---- 2. pinned ---- */
const uses = [...workflow.matchAll(/\buses: ([^\s#]+)/g)].map((m) => m[1]);
ok(uses.length >= 2, "the workflow uses its actions");
eq(uses.filter((u) => !/@[0-9a-f]{40}$/.test(u)), [], "every action is pinned by a 40-character commit SHA");
ok(/GITLEAKS_VERSION: "\d+\.\d+\.\d+"/.test(workflow), "gitleaks is pinned to an exact version");
ok(/SEMGREP_VERSION: "\d+\.\d+\.\d+"/.test(workflow), "Semgrep is pinned to an exact version");
const install = step("Install gitleaks (version and checksum pinned)");
ok(/checksums\.txt/.test(install) && /sha256sum -c -/.test(install), "the gitleaks download is checked against its published checksum before it is unpacked");
ok(install.indexOf("sha256sum -c -") < install.indexOf("tar xzf"), "checked, then unpacked");
ok(/pip install "semgrep==\$SEMGREP_VERSION"/.test(step("Install Semgrep (version pinned)")), "Semgrep installed at its pinned version");

/* ---- 3. gitleaks blocks ---- */
const gitleaks = step("gitleaks over the commits");
ok(/gitleaks git \. --config \.gitleaks\.toml --log-opts="\$COMMITS" --redact/.test(gitleaks), "gitleaks reads the range's commits, with this repository's config, redacted");
ok(/exit \$status\s*$/.test(gitleaks), "the step ends with gitleaks' own exit status");
ok(!/\|\| true|continue-on-error/.test(gitleaks), "nothing lets a gitleaks finding pass");
ok(!/continue-on-error/.test(workflow), "no step of the scans may fail and be ignored");

/* ---- 4. Semgrep reports only, for now ---- */
const semgrep = step("Semgrep on what the change adds (report only)");
ok(/--baseline-commit "\$BASELINE"/.test(semgrep), "Semgrep reports only what the change adds, against the base");
ok(/--config p\/default/.test(semgrep), "Semgrep's default rules (the framework packs found nothing in this code)");
ok(!/--error/.test(semgrep), "Semgrep reports only for its first month: no --error (switching it on changes this check)");
ok(/GITHUB_STEP_SUMMARY/.test(semgrep) && /GITHUB_STEP_SUMMARY/.test(gitleaks), "both scans write what they found to the job summary");

/* ---- 5. the allowlist is narrow ---- */
ok(/\[extend\]\s*\nuseDefault = true/.test(config), "gitleaks' default rules, extended, never replaced");
ok(!/^\s*\[\[?rules\]?\]?/m.test(config), "no rule of gitleaks' is redefined here");
ok(/\nregexTarget = "match"\n/.test(config), "an entry allows a match, not a line");
ok(!/^\s*(paths|commits|stopwords)\s*=/m.test(config), "no path, commit or stopword is allowed wholesale");
const regexes = [...config.matchAll(/'''(.*?)'''/g)].map((m) => m[1]);
eq(regexes.length, 2, "two kinds of known false positive are allowed");
ok(regexes.every((r) => r.startsWith("^") && r.endsWith("$")), "each is anchored at both ends: the whole match, nothing around it");
const allowed = (match) => regexes.some((r) => new RegExp(r).test(match));
const hex = (n) => "0123456789abcdef".repeat(8).slice(0, n);
for (const fp of [`ACCESS_AUD: "${hex(64)}"`, `AI_ACCESS_AUD: "${hex(64)}"`, `key: "mtg-viewer.v1"`, `key: "mtg-graph-copilot-filters.v1"`])
  ok(allowed(fp), `a known false positive is allowed: ${fp.slice(0, 30)}`);
/* The secret-shaped strings are put together here, at run time, so that no line of this file is one: the scans this
 * suite guards (and tools/local-ci.sh's) would rightly stop it otherwise. */
const fake = "kQ7vR2mX9pL4wN8sT1yB6cF3hJ5dG0aE";
const [apiKey, live, aws] = [["api", "key"].join("_"), ["sk", "live", fake.slice(0, 24)].join("_"), "AKIA" + "IOSFODNN7EXAMPLE"];
for (const secret of [
  `ACCESS_AUD: "${hex(63)}"`, `ACCESS_AUD: "${hex(64)}x"`, `ACCESS_TOKEN: "${hex(64)}"`, `ACCESS_AUD_SECRET: "${hex(64)}"`,
  `ACCESS_AUD: "${hex(64)}", ${apiKey}: "${fake}"`, `${apiKey}: "${fake}"`,
  `key: "${live}"`, `key: "${aws}"`, `key: "mtg-viewer.v1"; token = "ghp_x"`,
]) ok(!allowed(secret), `a secret-shaped match is not allowed: ${secret.slice(0, 40)}`);

console.log(`security-scans: ${checks} checks passed — on the Tests workflow's triggers and never a draft; actions, gitleaks and Semgrep pinned, gitleaks checksummed; gitleaks blocks over the commits, Semgrep reports what a change adds; the allowlist two anchored matches, secrets not among them`);
