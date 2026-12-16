const assert = require("node:assert/strict");
const test = require("node:test");
const config = require("../release.config.cjs");

test("package notes show the release change with a working commit link", async () => {
  const { generateNotes } = await import("@semantic-release/release-notes-generator");
  const plugins = new Map(config.plugins);
  const notes = await generateNotes(plugins.get("@semantic-release/release-notes-generator"), {
    cwd: process.cwd(), env: {}, logger: console,
    options: { repositoryUrl: "https://github.com/Nicxe/semantic-release-config.git" },
    commits: [
      { hash: "1234567890", message: "feat: Support the new engine", committerDate: "invalid" },
      { hash: "abcdef1234", message: "chore: Update internal tools" }
    ],
    lastRelease: { gitTag: "v1.5.2", version: "1.5.2" },
    nextRelease: { gitTag: "v1.6.0", version: "1.6.0" }
  });
  assert.match(notes, /Support the new engine/);
  assert.match(notes, /\[1234567\]\(https:\/\/github.com\/Nicxe\/semantic-release-config\/commit\/1234567890\)/);
  assert.doesNotMatch(notes, /undefined|Invalid Date|Update internal tools/);
});
