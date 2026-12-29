// Checks the tracked files for what may never be committed; runs in the Git hooks and in CI.
import { execFileSync } from "node:child_process";
import { existsSync, lstatSync, readFileSync, realpathSync } from "node:fs";
import { extname, join } from "node:path";

const COMMENT = { ".js": /^\/[/*]/, ".mjs": /^\/[/*]/, ".css": /^\/\*/, ".py": /^#/, ".sh": /^#/, ".yml": /^#/, ".html": /^<!--/ };

const IMAGE = /\.(jpe?g|png|webp|gif|avif|svg|tiff?|bmp|heic|heif|ico)$/i;

export function checkRepo(root, tracked) {
  const problems = [];
  for (const file of tracked) {
    if (/^(private|raw|people)\//.test(file)) problems.push(`${file}: tracked file under private/, raw/ or people/`);
    if (/^(\.claude\/)?CLAUDE\.md$/.test(file)) problems.push(`${file}: Claude Code then stops reading AGENTS.md, put the rules there`);
    if (/(^|\/)package-lock\.json$/.test(file)) problems.push(`${file}: npm lock file, use Yarn`);
    // `yarn check` only looks in public/, so an image elsewhere would go public unseen
    if (IMAGE.test(file) && !file.startsWith("public/") && file !== "docs/viewer.jpg") problems.push(`${file}: image outside public/, where no license check sees it; move it to public/images/ with a source, or remove it`);
    const path = join(root, file);
    // shortcut: reads the working tree, not the index; read `git show :file` if partial staging ever lets something through
    if (!existsSync(path) || !lstatSync(path).isFile()) continue;
    const text = readFileSync(path, "utf8");
    if (text.includes("\0")) {
      // The image rule above already reports an image
      if (!file.startsWith("public/") && !IMAGE.test(file)) problems.push(`${file}: binary file outside public/, where no license check sees it; move it to public/ with a source, or remove it`);
      continue;
    }
    const lines = text.split("\n");
    const comment = COMMENT[extname(file)];
    if (comment && !comment.test(lines[lines[0].startsWith("#!") ? 1 : 0] ?? "")) problems.push(`${file}: no header comment`);
    lines.forEach((line, i) => {
      if (/[\u2013\u2014]/.test(line)) problems.push(`${file}:${i + 1}: dash`);
    });
  }
  return problems;
}

if (process.argv[1] && realpathSync(process.argv[1]) === import.meta.filename) {
  const root = join(import.meta.dirname, "..");
  const list = (...args) => execFileSync("git", ["-C", root, "ls-files", "-z", ...args], { encoding: "utf8", maxBuffer: 1 << 26 }).split("\0").filter(Boolean);
  const problems = checkRepo(root, list());
  // `yarn check` trusts what the build makes again, so a copy added with `git add -f` would go public unseen
  for (const file of list("-ci", "--exclude-standard")) problems.push(`${file}: tracked although .gitignore ignores it, remove it from Git`);
  if (problems.length) {
    console.log(problems.join("\n"));
    process.exitCode = 1;
  }
}
