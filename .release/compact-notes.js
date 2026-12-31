"use strict";

const { execFileSync } = require("node:child_process");

const icons = {
  "New features": "✨", "Bug fixes": "🐛", Improvements: "🚀",
  Translations: "🌍", Blueprints: "🧩", Documentation: "📚"
};

function languageLabel(code) {
  const locale = new Intl.Locale(code.replaceAll("_", "-"));
  const region = locale.region;
  const flag = /^[A-Z]{2}$/.test(region)
    ? String.fromCodePoint(...[...region].map(c => 127397 + c.charCodeAt(0)))
    : "🌍";
  const name = new Intl.DisplayNames(["en"], { type: "language" }).of(locale.baseName);
  return flag + " **" + name + "**";
}

// Only an unambiguous delivery PR can be credited. A promotion PR can
// contain many unrelated changes and is never the originating PR.
function collectCredits({ repo, commits, target = "dev", request }) {
  if (!/^[a-zA-Z0-9_.-]+\/[a-zA-Z0-9_.-]+$/.test(repo)) {
    throw new Error("Expected a GitHub repository slug");
  }
  const credits = {};
  for (const { hash } of commits) {
    if (!/^[a-f0-9]{40}$/.test(hash)) continue;
    const endpoint = "repos/" + repo + "/commits/" + hash;
    try {
      const commit = request(endpoint);
      if (commit.sha !== hash || !commit.author?.login) continue;
      const login = commit.author.login;
      credits[hash] = { login };
      const prs = request(endpoint + "/pulls").filter(pr =>
        pr.merged_at && pr.base?.ref === target && pr.base.repo?.full_name === repo &&
        pr.user?.login === login && !["dev", "beta", "main"].includes(pr.head?.ref)
      );
      if (prs.length === 1) credits[hash].pr = prs[0].number;
    } catch {
      // Credit is optional. Retain the change even if GitHub is unavailable.
    }
  }
  return credits;
}

// The boundary is exclusive. A later merge can bring older commits into the
// release, so use ancestry instead of dates or a version string.
function prepareCompactNotes({ since, head, previous, cwd, locales = {}, credits = {} }) {
  const git = (...args) => execFileSync("git", args, { cwd, encoding: "utf8" }).trim();
  if (!/^[a-f0-9]{40}$/.test(since)) throw new Error("Expected a full boundary SHA");
  git("merge-base", "--is-ancestor", since, head);
  const hashes = new Set(git("rev-list", since + ".." + head).split("\n"));
  const languages = new Map();
  const changedPaths = new Map();
  const range = (previous ? previous + ".." : "") + head;
  if (Object.keys(locales).length) {
    const log = git("log", "--format=%H", "--name-only", range, "--", ...Object.values(locales));
    let hash;
    for (const line of log.split("\n")) {
      if (/^[a-f0-9]{40}$/.test(line)) hash = line;
      else if (line && hashes.has(hash)) {
        const changes = changedPaths.get(line) || new Set();
        changes.add(hash);
        changedPaths.set(line, changes);
      }
    }
  }
  for (const [component, dir] of Object.entries(locales)) {
    const files = ref => new Set(ref ? git("ls-tree", "--name-only", ref + ":" + dir)
      .split("\n").filter(file => file.endsWith(".json")) : []);
    const before = files(previous);
    const after = files(head);
    for (const file of after) {
      const code = file.slice(0, -5);
      if (code === "en") continue;
      const path = dir + "/" + file;
      const changes = changedPaths.get(path);
      if (!changes) continue;
      let key;
      try {
        key = new Intl.Locale(code.replaceAll("_", "-")).baseName;
      } catch {
        // A non-locale JSON file must not suppress a translation commit.
        continue;
      }
      const item = languages.get(key) || { added: [], updated: [], hashes: new Set() };
      item[before.has(file) ? "updated" : "added"].push(component);
      for (const hash of changes) item.hashes.add(hash);
      languages.set(key, item);
    }
  }
  return { hashes, credits, languages };
}

function creditText(credit, repo) {
  if (!credit || !/^[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,38})$/.test(credit.login)) return "";
  const login = credit.login;
  const author = "[**@" + login + "**](https://github.com/" + login + ")";
  const pr = Number.isSafeInteger(credit.pr) && credit.pr > 0
    ? " ([#" + credit.pr + "](https://github.com/" + repo + "/pull/" + credit.pr + "))" : "";
  return " " + author + pr;
}

function formatGroups(context, compact) {
  const repo = context.repoSlug;
  if (!/^[a-zA-Z0-9_.-]+\/[a-zA-Z0-9_.-]+$/.test(repo)) {
    throw new Error("Compact notes require a GitHub repository slug");
  }
  const updates = [];
  const translated = new Set([...compact.languages.values()].flatMap(item => [...item.hashes]));
  const added = [];
  for (const group of context.commitGroups) {
    group.icon = icons[group.title];
    group.commits = group.commits.filter(commit => {
      if (!compact.hashes.has(commit.hash)) return true;
      const detail = (commit.bodyIndented || "").trim();
      const refs = /^(?:(?:Fixes|Closes|Resolves) #\d+\.?\s*)+$/i.test(detail);
      if (commit.scope === "l10n" && !/#\d+/.test(detail) && translated.has(commit.hash)) {
        return false;
      }
      const credit = creditText(compact.credits[commit.hash], repo);
      if (detail && !refs) {
        // Preserve explanations and migration instructions in mixed releases.
        commit.credit = credit;
        return true;
      }
      const issues = detail.replace(/#(\d+)/g, "[#$1](https://github.com/" + repo + "/issues/$1)");
      commit.compactLine = commit.subject + credit + (issues ? " · " + issues : "");
      return true;
    });
  }
  for (const [code, item] of compact.languages) {
    const label = languageLabel(code);
    if (item.added.length) added.push(label + " is now available in " + item.added.join(" and ") + ".");
    if (item.updated.length) updates.push(label + " — " + item.updated.join(" and "));
  }
  context.commitGroups = context.commitGroups.filter(group => group.commits.length);
  if (!added.length && !updates.length) return;
  let translations = context.commitGroups.find(group => group.title === "Translations");
  if (!translations) {
    translations = { title: "Translations", icon: icons.Translations, commits: [] };
    const index = context.commitGroups.findIndex(group =>
      ["Blueprints", "Documentation"].includes(group.title));
    context.commitGroups.splice(index < 0 ? context.commitGroups.length : index, 0, translations);
  }
  translations.newLanguages = added;
  translations.updatedLanguages = updates;
}

module.exports = { prepareCompactNotes, formatGroups, collectCredits };
