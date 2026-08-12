# StewardCheck

**Know whether your repository is ready to welcome users, contributors, and future maintainers.**

StewardCheck is a zero-dependency CLI and GitHub Action that turns repository maintenance signals into an actionable health report. It checks community standards, governance, security, automation, testing, releases, and recent activity—locally, without uploading source code.

> A score is a conversation starter, not a measure of a project's worth. StewardCheck reports observable repository practices; it does not measure code quality, maintainer effort, adoption, or ecosystem importance.

## Quick start

Requires Node.js 20 or newer.

```bash
npx github:EricXiang400/stewardcheck .
```

Generate a Markdown report:

```bash
npx github:EricXiang400/stewardcheck . --format markdown --output stewardcheck.md
```

Use the result as a CI guardrail:

```bash
npx github:EricXiang400/stewardcheck . --fail-under 80
```

## What it checks

| Area | Signals |
|---|---|
| Community | README, license, contribution guide, code of conduct, support policy |
| Security | Security policy, automated dependency updates |
| Governance | CODEOWNERS review routing |
| Workflow | Issue templates and pull-request template |
| Automation | GitHub Actions workflows |
| Quality | Test directory or package test command |
| Releases | Change history and Git version tags |
| Maintenance | Most recent Git commit within 180 days |

Checks have transparent weights in [`src/audit.mjs`](src/audit.mjs). Git-derived checks can be skipped with `--no-git`.

## GitHub Action

Add `.github/workflows/stewardcheck.yml` to your repository:

```yaml
name: Repository health

on:
  pull_request:
  push:
    branches: [main]

permissions:
  contents: read

jobs:
  audit:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
        with:
          fetch-depth: 0
      - uses: EricXiang400/stewardcheck@v0.1.0
        with:
          fail-under: 70
```

The action writes the full report to the GitHub step summary.

## Output formats

- `text` for terminals (default)
- `markdown` for pull requests, issues, and build summaries
- `json` for automation, with a versioned `schemaVersion`

Run `stewardcheck --help` for every option.

## Design principles

- **Local first:** source contents never leave the machine.
- **Zero dependencies:** a small install and a narrow supply-chain surface.
- **Explain every result:** every missing check includes a specific next action.
- **No vanity-metric theater:** the tool does not equate stars with project health.

## Contributing

Ideas and small pull requests are welcome. Read [CONTRIBUTING.md](CONTRIBUTING.md) before starting. For vulnerabilities, follow [SECURITY.md](SECURITY.md) instead of opening a public issue.

## License

[MIT](LICENSE) © 2026 Eric Xiang
