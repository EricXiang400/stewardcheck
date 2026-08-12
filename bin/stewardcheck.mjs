#!/usr/bin/env node

import { writeFile } from "node:fs/promises";
import process from "node:process";
import { auditRepository } from "../src/audit.mjs";
import { formatJson, formatMarkdown, formatText } from "../src/formatters.mjs";

const VERSION = "0.1.0";

function usage() {
  return `StewardCheck ${VERSION}

Audit an open-source repository's maintenance readiness.

Usage:
  stewardcheck [path] [options]

Options:
  --format <text|markdown|json>  Output format (default: text)
  --output <file>                Write the report to a file
  --fail-under <0-100>           Exit 1 when score is below the threshold
  --no-git                       Skip local Git activity checks
  -h, --help                     Show help
  -v, --version                  Show version
`;
}

function parseArgs(argv) {
  const options = { path: ".", format: "text", output: null, failUnder: null, includeGit: true };
  let pathSet = false;

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--help" || arg === "-h") options.help = true;
    else if (arg === "--version" || arg === "-v") options.version = true;
    else if (arg === "--no-git") options.includeGit = false;
    else if (arg === "--format") options.format = argv[++index];
    else if (arg === "--output") options.output = argv[++index];
    else if (arg === "--fail-under") options.failUnder = Number(argv[++index]);
    else if (arg.startsWith("-")) throw new Error(`Unknown option: ${arg}`);
    else if (!pathSet) {
      options.path = arg;
      pathSet = true;
    } else throw new Error(`Unexpected argument: ${arg}`);
  }

  if (!['text', 'markdown', 'json'].includes(options.format)) {
    throw new Error(`Unsupported format: ${options.format}`);
  }
  if (options.failUnder !== null && (!Number.isFinite(options.failUnder) || options.failUnder < 0 || options.failUnder > 100)) {
    throw new Error("--fail-under must be a number from 0 to 100");
  }
  return options;
}

async function main() {
  let options;
  try {
    options = parseArgs(process.argv.slice(2));
  } catch (error) {
    console.error(`Error: ${error.message}\n\n${usage()}`);
    process.exitCode = 2;
    return;
  }

  if (options.help) return console.log(usage());
  if (options.version) return console.log(VERSION);

  try {
    const report = await auditRepository(options.path, { includeGit: options.includeGit });
    const formatted = options.format === "json"
      ? formatJson(report)
      : options.format === "markdown"
        ? formatMarkdown(report)
        : formatText(report);

    if (options.output) {
      await writeFile(options.output, `${formatted}\n`, "utf8");
      console.log(`StewardCheck wrote ${options.format} report to ${options.output}`);
    } else {
      console.log(formatted);
    }

    if (options.failUnder !== null && report.score < options.failUnder) process.exitCode = 1;
  } catch (error) {
    console.error(`StewardCheck could not audit the repository: ${error.message}`);
    process.exitCode = 2;
  }
}

await main();
