import { access, readFile, readdir, stat } from "node:fs/promises";
import { constants } from "node:fs";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { resolve, join, basename } from "node:path";

const execFileAsync = promisify(execFile);

const CHECKS = [
  { id: "readme", category: "Community", title: "README", weight: 12, paths: ["README.md", "README.rst", "README"] , advice: "Add a README with the problem, quick start, and examples." },
  { id: "license", category: "Community", title: "Open-source license", weight: 10, paths: ["LICENSE", "LICENSE.md", "COPYING"], advice: "Add an OSI-approved license so reuse terms are explicit." },
  { id: "contributing", category: "Community", title: "Contribution guide", weight: 8, paths: ["CONTRIBUTING.md", ".github/CONTRIBUTING.md"], advice: "Explain setup, tests, and the pull-request process." },
  { id: "conduct", category: "Community", title: "Code of conduct", weight: 5, paths: ["CODE_OF_CONDUCT.md", ".github/CODE_OF_CONDUCT.md"], advice: "Set community behavior and enforcement expectations." },
  { id: "security", category: "Security", title: "Security policy", weight: 8, paths: ["SECURITY.md", ".github/SECURITY.md"], advice: "Document supported versions and private vulnerability reporting." },
  { id: "support", category: "Community", title: "Support policy", weight: 4, paths: ["SUPPORT.md", ".github/SUPPORT.md"], advice: "Tell users where to ask questions and report defects." },
  { id: "codeowners", category: "Governance", title: "CODEOWNERS", weight: 6, paths: ["CODEOWNERS", ".github/CODEOWNERS", "docs/CODEOWNERS"], advice: "Route reviews with a CODEOWNERS file." },
  { id: "issues", category: "Workflow", title: "Issue templates", weight: 5, directory: ".github/ISSUE_TEMPLATE", advice: "Add focused bug and feature issue forms." },
  { id: "pulls", category: "Workflow", title: "Pull-request template", weight: 5, paths: [".github/PULL_REQUEST_TEMPLATE.md", "PULL_REQUEST_TEMPLATE.md"], advice: "Prompt contributors for context, testing, and risk." },
  { id: "ci", category: "Automation", title: "Continuous integration", weight: 9, directory: ".github/workflows", extensions: [".yml", ".yaml"], advice: "Run tests automatically on pull requests." },
  { id: "dependency_updates", category: "Security", title: "Dependency updates", weight: 5, paths: [".github/dependabot.yml", "renovate.json", ".renovaterc", ".renovaterc.json"], advice: "Configure Dependabot or Renovate." },
  { id: "tests", category: "Quality", title: "Automated tests", weight: 8, detect: "tests", advice: "Add automated tests and a standard test command." },
  { id: "changelog", category: "Releases", title: "Change history", weight: 5, paths: ["CHANGELOG.md", "HISTORY.md", "NEWS.md"], advice: "Keep a user-facing change history." },
  { id: "releases", category: "Releases", title: "Version tags", weight: 5, detect: "tags", advice: "Create versioned releases or tags." },
  { id: "activity", category: "Maintenance", title: "Recent activity", weight: 5, detect: "activity", advice: "Document maintenance status if development is intentionally quiet." }
];

async function exists(path) {
  try {
    await access(path, constants.F_OK);
    return true;
  } catch {
    return false;
  }
}

async function hasDirectoryEntries(path, extensions = null) {
  try {
    const entries = await readdir(path, { withFileTypes: true });
    return entries.some((entry) => entry.isFile() && (!extensions || extensions.some((extension) => entry.name.endsWith(extension))));
  } catch {
    return false;
  }
}

async function detectTests(root) {
  for (const directory of ["test", "tests", "__tests__", "spec"]) {
    if (await exists(join(root, directory))) return { passed: true, detail: directory };
  }

  const packagePath = join(root, "package.json");
  if (await exists(packagePath)) {
    try {
      const pkg = JSON.parse(await readFile(packagePath, "utf8"));
      const command = pkg.scripts?.test;
      if (command && !command.includes("no test specified")) return { passed: true, detail: "package.json test script" };
    } catch {}
  }
  return { passed: false };
}

async function git(root, args) {
  try {
    const { stdout } = await execFileAsync("git", ["-C", root, ...args], { timeout: 4000 });
    return stdout.trim();
  } catch {
    return null;
  }
}

async function runCheck(root, check, includeGit) {
  if (check.paths) {
    for (const path of check.paths) {
      if (await exists(join(root, path))) return { passed: true, detail: path };
    }
    return { passed: false };
  }
  if (check.directory) {
    const passed = await hasDirectoryEntries(join(root, check.directory), check.extensions);
    return { passed, detail: passed ? check.directory : undefined };
  }
  if (check.detect === "tests") return detectTests(root);
  if (!includeGit) return { passed: null, detail: "skipped" };
  if (check.detect === "tags") {
    const tags = await git(root, ["tag", "--list"]);
    return { passed: tags === null ? null : tags.length > 0, detail: tags ? `${tags.split("\n").length} tag(s)` : undefined };
  }
  if (check.detect === "activity") {
    const date = await git(root, ["log", "-1", "--format=%cI"]);
    if (date === null) return { passed: null, detail: "not a Git repository" };
    if (!date) return { passed: false };
    const days = Math.floor((Date.now() - new Date(date).getTime()) / 86_400_000);
    return { passed: days <= 180, detail: days === 0 ? "today" : `${days} day(s) ago` };
  }
  return { passed: false };
}

export async function auditRepository(inputPath, options = {}) {
  const root = resolve(inputPath);
  const info = await stat(root);
  if (!info.isDirectory()) throw new Error(`${root} is not a directory`);

  const results = [];
  for (const check of CHECKS) {
    const outcome = await runCheck(root, check, options.includeGit !== false);
    results.push({ ...check, ...outcome });
  }

  const counted = results.filter((check) => check.passed !== null);
  const possible = counted.reduce((sum, check) => sum + check.weight, 0);
  const earned = counted.filter((check) => check.passed).reduce((sum, check) => sum + check.weight, 0);
  const score = possible === 0 ? 0 : Math.round((earned / possible) * 100);

  return {
    schemaVersion: 1,
    project: basename(root),
    path: root,
    score,
    grade: score >= 90 ? "A" : score >= 80 ? "B" : score >= 70 ? "C" : score >= 60 ? "D" : "F",
    summary: {
      passed: results.filter((check) => check.passed === true).length,
      missing: results.filter((check) => check.passed === false).length,
      skipped: results.filter((check) => check.passed === null).length
    },
    checks: results.map(({ paths, directory, extensions, detect, ...check }) => check)
  };
}
