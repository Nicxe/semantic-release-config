# @nicxe/semantic-release-config

Shared semantic-release configuration for Nicxe repositories.

## Compatibility

Use Node.js 26.13 or later for semantic-release 26. Keep the plugins aligned
with the release engine. The packed consumer tests cover both sets.

| semantic-release | Analyzer | Exec | GitHub | Notes generator | Conventional Commits preset |
| --- | --- | --- | --- | --- | --- |
| 24 and 25 | 13 | 7 | 12 | 14 | 9 |
| 26 | 14 | 8 | 13 | 15 | 10 |

## Installation

Install the release tools as development dependencies in the consuming project.

```bash
npm install --save-dev @nicxe/semantic-release-config@^1.6.0 semantic-release@26 \
  @semantic-release/core@1 @semantic-release/commit-analyzer@14 \
  @semantic-release/exec@8 @semantic-release/github@13 \
  @semantic-release/release-notes-generator@15 conventional-changelog-conventionalcommits@10
```

## Usage

Call the configuration factory in `release.config.cjs` with the paths for your integration.

```javascript
module.exports = require("@nicxe/semantic-release-config")({
  componentDir: "custom_components/example",
  manifestPath: "custom_components/example/manifest.json",
  projectName: "Example",
  repoSlug: "owner/example"
});
```

The factory prepares a ZIP and creates GitHub drafts by default. For an asset
project, pass `kind: "assets"` and an `assets` array instead of integration
paths. Only the release workflow of this configuration package publishes to npm.

Run `npm ci` and `npm test` with Node.js 26. Run `bash scripts/test-consumer.sh 26`
to test the packed package. Use Node.js 22.23.3 for the 24 and 25 profiles.

## Commit message format

This config uses [Conventional Commits](https://www.conventionalcommits.org/):

| Commit type | Release type |
|-------------|--------------|
| `fix:` | Patch release |
| `feat:` | Minor release |
| `BREAKING CHANGE:` | Major release |

Use plain-text, user-facing summaries. Release formatting is applied by the
shared template, so commit subjects must not contain Markdown. Keep commit
bodies empty unless they add essential user context, migration guidance, or a
resolved-issue reference such as `Fixes #123`.

The template shows `feat`, `fix`, `perf`, legacy `blue`, and `docs` entries.
It also shows only user-facing chores with one of these scopes:
`translations`, `i18n`, `l10n`, `accessibility`, `a11y`, or `compatibility`. Internal
chores, refactors, tests, CI, build work, dependency maintenance, branch
synchronization, release tooling, and formatting-only commits are omitted.

For a breaking change, use `feat(scope)!:` or `fix(scope)!:` and a final
`BREAKING CHANGE:` footer. Use `feat(blueprint):` for a new or materially
expanded blueprint instead of a custom `blue:` type.

Pass `f1Theme: true` when generating F1 Sensor release notes to add its race
banner above the beta notice. Other repositories keep the shared layout without
the F1-specific decoration.

The template reserves a `release-editorial` HTML-comment block for consumers
that collect an editorial introduction before a release is merged. The block is
invisible in rendered Markdown and can safely be replaced or removed when a
draft release is created.

## License

MIT
