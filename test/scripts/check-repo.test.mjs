// Guards the repository check: headers, dashes, private files, a CLAUDE.md, stray images and the npm lock file.
import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, copyFileSync } from "node:fs";
import { execFileSync, spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { checkRepo } from "../../scripts/check-repo.mjs";

function check(t, files) {
  const root = mkdtempSync(join(tmpdir(), "check-repo-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  for (const [file, text] of Object.entries(files)) {
    mkdirSync(dirname(join(root, file)), { recursive: true });
    writeFileSync(join(root, file), text);
  }
  return checkRepo(root, Object.keys(files));
}

test("a code file without a header comment is reported", (t) => {
  assert.deepEqual(check(t, { "src/a.js": "import x from \"y\";\n" }), ["src/a.js: no header comment"]);
});

test("an em dash or en dash in tracked text is reported", (t) => {
  assert.deepEqual(check(t, { "docs/x.md": "a\nb\nc \u2014 d\n" }), ["docs/x.md:3: dash"]);
  assert.deepEqual(check(t, { "docs/x.md": "a\nb\n1900\u20131910\n" }), ["docs/x.md:3: dash"]);
});

test("a tracked file under private/, raw/ or people/ is reported", (t) => {
  assert.deepEqual(check(t, { "private/README.md": "x\n", "private/a.txt": "x\n", "raw/b.txt": "x\n", "people/c.yaml": "a: 1\n" }),
    ["private/README.md: tracked file under private/, raw/ or people/", "private/a.txt: tracked file under private/, raw/ or people/", "raw/b.txt: tracked file under private/, raw/ or people/", "people/c.yaml: tracked file under private/, raw/ or people/"]);
});

test("a CLAUDE.md that keeps Claude Code from reading AGENTS.md is reported", (t) => {
  assert.deepEqual(check(t, { "CLAUDE.md": "x\n", ".claude/CLAUDE.md": "x\n", "AGENTS.md": "x\n" }), [
    "CLAUDE.md: Claude Code then stops reading AGENTS.md, put the rules there",
    ".claude/CLAUDE.md: Claude Code then stops reading AGENTS.md, put the rules there",
  ]);
});

test("a tracked image outside public/ is reported, docs/viewer.jpg is not", (t) => {
  assert.deepEqual(check(t, { "public/images/a.jpg": "x\n", "docs/viewer.jpg": "x\n", "docs/shut.jpg": "x\n", "src/SHUT.PNG": "x\n" }), [
    "docs/shut.jpg: image outside public/, where no license check sees it; move it to public/images/ with a source, or remove it",
    "src/SHUT.PNG: image outside public/, where no license check sees it; move it to public/images/ with a source, or remove it",
  ]);
});

test("a tracked binary file outside public/ is reported, one under public/ is not", (t) => {
  assert.deepEqual(check(t, { "docs/scan.pdf": "%PDF\0x\n", "public/scan.pdf": "%PDF\0x\n" }), [
    "docs/scan.pdf: binary file outside public/, where no license check sees it; move it to public/ with a source, or remove it",
  ]);
});

test("package-lock.json is reported", (t) => {
  assert.deepEqual(check(t, { "package-lock.json": "{}\n" }), ["package-lock.json: npm lock file, use Yarn"]);
});

test("data records, images and generated files need no header", (t) => {
  assert.deepEqual(check(t, {
    "data/sources/a.yaml": "title: a\n",
    "public/images/a.jpg": "\0\u2014",
    "SOURCES.md": "# Sources\n",
    "yarn.lock": "",
    "scripts/a.mjs": "#!/usr/bin/env node\n// Why.\n",
  }), []);
});

test("the command exits 1 with the message on a problem and 0 on a clean repository", (t) => {
  const root = mkdtempSync(join(tmpdir(), "check-repo-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  mkdirSync(join(root, "scripts"));
  copyFileSync(new URL("../../scripts/check-repo.mjs", import.meta.url), join(root, "scripts/check-repo.mjs"));
  execFileSync("git", ["init", "-q", root]);
  const run = () => spawnSync(process.execPath, [join(root, "scripts/check-repo.mjs")], { encoding: "utf8" });
  assert.equal(run().status, 0);
  writeFileSync(join(root, "package-lock.json"), "{}\n");
  execFileSync("git", ["-C", root, "add", "package-lock.json"]);
  const { status, stdout } = run();
  assert.deepEqual([status, stdout], [1, "package-lock.json: npm lock file, use Yarn\n"]);
});

test("a file that is tracked although the repo ignores it is reported", (t) => {
  const root = mkdtempSync(join(tmpdir(), "check-repo-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  mkdirSync(join(root, "scripts"));
  copyFileSync(new URL("../../scripts/check-repo.mjs", import.meta.url), join(root, "scripts/check-repo.mjs"));
  execFileSync("git", ["init", "-q", root]);
  writeFileSync(join(root, ".gitignore"), "public/llms.txt\n");
  mkdirSync(join(root, "public"));
  writeFileSync(join(root, "public/llms.txt"), "x\n");
  execFileSync("git", ["-C", root, "add", "-f", "public/llms.txt"]);
  const { status, stdout } = spawnSync(process.execPath, [join(root, "scripts/check-repo.mjs")], { encoding: "utf8" });
  assert.deepEqual([status, stdout], [1, "public/llms.txt: tracked although .gitignore ignores it, remove it from Git\n"]);
});
