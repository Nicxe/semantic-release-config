const assert = require("node:assert/strict");
const test = require("node:test");

const createConfig = require(process.env.TEST_PACKED_CONFIG
  ? "@nicxe/semantic-release-config"
  : "../index.js");

async function generateNotes(commits, optionsOverride = {}) {
  const config = createConfig({
    kind: "assets",
    assets: [{ path: "card.js" }],
    projectName: "F1 Sensor",
    repoSlug: "Nicxe/f1_sensor",
    f1Theme: true,
    notifyIssues: false,
    ...optionsOverride
  });
  const [, options] = config.plugins.find(
    ([name]) => name === "@semantic-release/release-notes-generator"
  );
  const { generateNotes: render } = await import(
    "@semantic-release/release-notes-generator"
  );
  return render(options, {
    cwd: process.cwd(),
    env: process.env,
    logger: console,
    options: { repositoryUrl: "https://github.com/Nicxe/f1_sensor.git" },
    commits,
    lastRelease: { gitTag: "v1.0.0", version: "1.0.0" },
    nextRelease: {
      gitTag: "v1.1.0-beta.1",
      version: "1.1.0-beta.1",
      channel: "beta"
    }
  });
}

async function generateNotesWithContributors(contributors) {
  const previous = process.env.RELEASE_CONTRIBUTORS;
  process.env.RELEASE_CONTRIBUTORS = JSON.stringify(contributors);
  try {
    return await generateNotes([
      { hash: "contributors", message: "feat(card): Add contributor credits" }
    ]);
  } finally {
    if (previous === undefined) delete process.env.RELEASE_CONTRIBUTORS;
    else process.env.RELEASE_CONTRIBUTORS = previous;
  }
}

test("renders user-facing release notes without internal commit noise", async () => {
  const notes = await generateNotes([
    { hash: "1", message: "feat(card): Add timing comparison" },
    {
      hash: "2",
      message:
        "fix(integration): Restore delayed race timing\n\nKeeps live timing connected through the finish.\n\nFixes #772."
    },
    {
      hash: "3",
      message: "chore(translations): Improve Swedish live data card labels"
    },
    {
      hash: "4",
      message: "chore(accessibility): Improve keyboard navigation"
    },
    { hash: "5", message: "chore: Update release tooling" },
    { hash: "6", message: "test: Cover release-note generation" },
    { hash: "7", message: "fix(card): **Keep replay details visible**" },
    {
      hash: "8",
      message: "chore(translations): Improve Swedish live data card labels"
    },
    {
      hash: "9",
      message:
        "chore(l10n): update Portuguese translation\n\nTranslation: F1 Sensor/Integration\nLanguage: Portuguese\nProgress: 57.3% (113 of 197 strings)\nTranslate-URL: https://hosted.weblate.org/projects/f1-sensor/integration/pt/"
    }
  ]);

  const downloadShield =
    /github\/downloads\/Nicxe\/f1_sensor\/v1\.1\.0-beta\.1\/total/;
  assert.match(notes, downloadShield);
  assert.match(notes, /This is a \*\*beta release\*\*/);
  assert.match(notes, /GitHub Sponsors/);
  assert.match(notes, /🏎️ 🏁 🏎️ 🏁 🏎️ 🏁 🏎️ 🏁 🏎️ 🏁/);
  assert.match(notes, /🏎️ 🏁 🏎️ 🏁 🏎️ 🏁 🏎️ 🏁 🏎️ 🏁\n\n---\n\n⚠️/);
  assert.match(notes, /<!-- release-editorial:start -->/);
  assert.match(notes, /Optional editorial summary/);
  assert.match(notes, /<!-- release-editorial:end -->/);
  assert.match(notes, /### New features/);
  assert.match(notes, /### Bug fixes/);
  assert.match(notes, /### Improvements/);
  assert.match(notes, /### Translations/);
  assert.match(notes, /\*\*Update Portuguese translation\*\*/);
  assert.match(notes, /Updated Portuguese translation through Weblate\./);
  assert.doesNotMatch(notes, /## \*\*F1 Sensor – v1\.1\.0-beta\.1\*\*/);
  assert.doesNotMatch(notes, /^> ⭐/m);
  assert.doesNotMatch(notes, /### Support F1 Sensor/);
  assert.match(notes, /\*\*Keep replay details visible\*\*/);
  assert.match(notes, /Keeps live timing connected through the finish\. Fixes #772\./);
  assert.doesNotMatch(notes, /\*\*\*\*Keep replay details visible\*\*\*\*/);
  assert.doesNotMatch(notes, /Update release tooling/);
  assert.doesNotMatch(notes, /Cover release-note generation/);
  assert.ok(
    notes.lastIndexOf("github/downloads/") > notes.lastIndexOf("Buy Me A Coffee")
  );
  assert.equal(
    (notes.match(/Improve Swedish live data card labels/g) || []).length,
    1
  );
});

test("renders filtered authors and contributors when the release workflow provides them", async () => {
  const notes = await generateNotesWithContributors(["alice", "bob"]);

  assert.match(notes, /### Authors & contributors/);
  assert.match(
    notes,
    /Thanks to \[@alice\]\(https:\/\/github\.com\/alice\) and \[@bob\]\(https:\/\/github\.com\/bob\) for contributing to this release\./
  );
});

test("uses a consumer's template and preserves Markdown and issue references", async (t) => {
  const fs = require("node:fs");
  const path = require("node:path");
  const dir = fs.mkdtempSync(path.join(require("node:os").tmpdir(), "notes-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const templatePath = path.join(dir, "custom.hbs");
  fs.writeFileSync(templatePath,
    "{{projectName}} {{version}}\n{{#each commitGroups}}{{#each commits}}" +
    "{{subject}}\n{{bodyIndented}}{{/each}}{{/each}}");
  const notes = await generateNotes([
    { hash: "custom", message: "fix: Keep A & B visible\n\nFixes #42" }
  ], { templatePath });
  assert.equal(notes.trim(), "F1 Sensor 1.1.0-beta.1\nKeep A & B visible\n  Fixes #42");
});

test("loads the integration plugins and keeps GitHub drafts separate from npm", async () => {
  const config = createConfig({
    componentDir: "custom_components/example",
    manifestPath: "custom_components/example/manifest.json"
  });
  const plugins = new Map(config.plugins);
  assert.equal(plugins.has("@semantic-release/npm"), false);
  assert.equal(plugins.get("@semantic-release/github").draftRelease, true);
  assert.match(plugins.get("@semantic-release/exec").prepareCmd, /example\.zip/);
  for (const [name] of config.plugins) await import(name);
  const { analyzeCommits } = await import("@semantic-release/commit-analyzer");
  const release = await analyzeCommits(plugins.get("@semantic-release/commit-analyzer"), {
    cwd: process.cwd(), env: process.env, logger: console,
    commits: [{ hash: "change", message: "feat: Support a new project" }]
  });
  assert.equal(release, "minor");
});

test("mixed notes keep legacy prose, migration instructions and distinct issue and PR links", async () => {
  const notes = await generateNotes([
    { hash: "old", message: "feat: Add the schedule\n\nSee the next session." },
    { hash: "new", message: "fix: Keep standings current\n\nFixes #12. Fixes #13." },
    { hash: "direct", message: "fix: Keep the clock running" },
    { hash: "migration", message: "feat!: Replace the card\n\nBREAKING CHANGE: Migrate the dashboard." },
    { hash: "internal", message: "chore(deps): Update tooling" }
  ], { compactNotes: {
    hashes: new Set(["new", "direct", "migration", "internal"]),
    credits: { new: { login: "Nicxe", pr: 34 }, direct: { login: "Nicxe" } },
    languages: new Map()
  } });
  assert.match(notes, /- \*\*Add the schedule\*\*\n  See the next session\./);
  assert.match(notes, /### 🐛 Bug fixes/);
  assert.match(notes, /Keep standings current .*@Nicxe.*\/pull\/34.*\/issues\/12.*\/issues\/13/);
  assert.match(notes, /Keep the clock running .*@Nicxe.*\n/);
  assert.match(notes, /BREAKING CHANGE: Migrate the dashboard/);
  assert.doesNotMatch(notes, /Update tooling/);
});

test("language additions are visible and updates are grouped by language and component", async t => {
  const fs = require("node:fs");
  const path = require("node:path");
  const cwd = fs.mkdtempSync(path.join(require("node:os").tmpdir(), "notes-languages-"));
  t.after(() => fs.rmSync(cwd, { recursive: true, force: true }));
  const git = (...args) => require("node:child_process").execFileSync("git", args, { cwd, encoding: "utf8" }).trim();
  git("init", "-q");
  git("config", "user.name", "Fixture");
  git("config", "user.email", "fixture@example.invalid");
  const write = (dir, code, value) => {
    fs.mkdirSync(path.join(cwd, dir), { recursive: true });
    fs.writeFileSync(path.join(cwd, dir, code + ".json"), JSON.stringify({ label: value }));
  };
  write("integration", "sv", "old");
  write("card", "sv", "old");
  write("integration", "fr", "old");
  git("add", "integration", "card");
  git("commit", "-qm", "Initial");
  const since = git("rev-parse", "HEAD");
  write("integration", "es", "new");
  write("card", "es-ES", "new");
  write("card", "fr", "new");
  write("integration", "sv", "updated");
  write("card", "sv", "updated");
  git("add", "integration", "card");
  git("commit", "-qm", "chore(l10n): update Swedish translation\n\nLanguage: Swedish");
  const head = git("rev-parse", "HEAD");
  const compactNotes = createConfig.prepareCompactNotes({
    cwd, since, previous: since, head, locales: { Integration: "integration", Card: "card" }
  });
  const notes = await generateNotes([{ hash: head, message: git("show", "-s", "--format=%B") }], { compactNotes });
  assert.match(notes, /🌍 \*\*Spanish\*\* is now available in Integration/);
  assert.match(notes, /🇪🇸 \*\*European Spanish\*\* is now available in Card/);
  assert.match(notes, /🌍 \*\*French\*\* is now available in Card/);
  assert.match(notes, /<summary>Updated languages · 1<\/summary>[\s\S]*Swedish.*Integration and Card/);
  assert.doesNotMatch(notes, /Updated Swedish translation through Weblate/);
  assert.match(notes, /### 🌍 Translations[\s\S]*\*\*New languages\*\*[\s\S]*<summary>Updated languages/);
  assert.equal(notes.match(/### 🌍 Translations/g).length, 1);
});

test("credits distinguish direct commits, delivery PRs and promotions, including API failure", () => {
  const repo = "Nicxe/f1_sensor";
  const hashes = ["a", "b", "c", "d"].map(char => char.repeat(40));
  const delivery = {
    merged_at: "2026-12-30", base: { ref: "dev", repo: { full_name: repo } },
    user: { login: "Nicxe" }, head: { ref: "feature" }, number: 1160
  };
  const credits = createConfig.collectCredits({
    repo, commits: hashes.map(hash => ({ hash })),
    request: endpoint => {
      const hash = endpoint.split("/")[4];
      if (hash === hashes[3]) throw new Error("Offline");
      if (!endpoint.endsWith("/pulls")) return { sha: hash, author: { login: "Nicxe" } };
      if (hash === hashes[0]) return [delivery];
      if (hash === hashes[1]) return [{ ...delivery, head: { ref: "beta" } }];
      return [delivery, { ...delivery, number: 1161 }];
    }
  });
  assert.deepEqual(credits, {
    [hashes[0]]: { login: "Nicxe", pr: 1160 },
    [hashes[1]]: { login: "Nicxe" },
    [hashes[2]]: { login: "Nicxe" }
  });
});
