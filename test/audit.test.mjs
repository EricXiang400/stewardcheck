import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { auditRepository } from "../src/audit.mjs";
import { formatJson, formatMarkdown, formatText } from "../src/formatters.mjs";

async function fixture(files) {
  const root = await mkdtemp(join(tmpdir(), "stewardcheck-"));
  for (const [path, contents] of Object.entries(files)) {
    await mkdir(dirname(join(root, path)), { recursive: true });
    await writeFile(join(root, path), contents);
  }
  return root;
}

test("scores detected community files and skips Git checks", async () => {
  const root = await fixture({
    "README.md": "# Example",
    "LICENSE": "MIT",
    "SECURITY.md": "Email security@example.com",
    "package.json": JSON.stringify({ scripts: { test: "node --test" } }),
    ".github/workflows/ci.yml": "name: CI"
  });
  const report = await auditRepository(root, { includeGit: false });
  assert.equal(report.checks.find((check) => check.id === "readme").passed, true);
  assert.equal(report.checks.find((check) => check.id === "contributing").passed, false);
  assert.equal(report.checks.find((check) => check.id === "tests").passed, true);
  assert.equal(report.summary.skipped, 2);
  assert.ok(report.score > 40);
});

test("formatters produce useful machine and human output", async () => {
  const root = await fixture({ "README.md": "# Example" });
  const report = await auditRepository(root, { includeGit: false });
  assert.match(formatText(report), /Next actions/);
  assert.match(formatMarkdown(report), /\| README \|/);
  assert.equal(JSON.parse(formatJson(report)).schemaVersion, 1);
});
