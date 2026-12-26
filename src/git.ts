import { execFileSync } from "node:child_process";
import { readFileSync, lstatSync, realpathSync } from "node:fs";
import { join, relative, isAbsolute } from "node:path";
import { structuredPatch } from "diff";

export function clean(s: string) {
  return s
    .replace(
      /(?:-----BEGIN [^-]*PRIVATE KEY-----)[\s\S]*?(?:-----END [^-]*PRIVATE KEY-----|$)/gi,
      "[redacted]",
    )
    .replace(
      /(password|passwd|secret|token|api[_-]?key|authorization|access[_-]?key)["']?\s*[:=]\s*[^\n]+/gi,
      "$1 = [redacted]",
    )
    .replace(
      /(?:Bearer\s+\S+|sk-[\w-]{12,}|gh[pousr]_\w+|AKIA[A-Z0-9]{16}|:\/\/[^/\s]+:[^/\s]+@)/gi,
      "[redacted]",
    );
}
function allowed(name: string) {
  return (
    !isAbsolute(name) &&
    !name.split("/").includes("..") &&
    !/(^|\/)(\.env|\.git\/|\.ssh\/|\.npmrc|\.aws\/|node_modules\/|dist\/|vendor\/|id_rsa|id_ed25519)|credential|secret|\.pem$|\.key$|\.pfx$|\.p12$|lock\.(json|yaml)$|\.lock$|\.min\.js$/i.test(
      name,
    )
  );
}
export type Snapshot = {
  head: string;
  dirty: Record<string, string | null>;
  limited: boolean;
};
export type Piece = {
  file: string;
  start: number;
  removed: boolean;
  code: string;
  patch: string;
};
export function repo(cwd: string) {
  function git(...args: string[]) {
    return execFileSync("git", ["--no-optional-locks", ...args], {
      cwd,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
      timeout: 5000,
      maxBuffer: 8e6,
    }).trimEnd();
  }
  const root = realpathSync(git("rev-parse", "--show-toplevel"));
  cwd = root;
  function names(...args: string[]) {
    return git(...args)
      .split("\0")
      .filter((s) => s && allowed(s));
  }
  function read(file: string, rev?: string) {
    try {
      let content: string;
      if (rev) {
        if (+git("cat-file", "-s", rev + ":" + file) > 150000) return null;
        content = git("show", rev + ":" + file);
      } else {
        const f = join(root, file),
          st = lstatSync(f);
        if (
          !st.isFile() ||
          st.size > 150000 ||
          relative(root, realpathSync(f)) !== relative(root, f)
        )
          return null;
        content = readFileSync(f, "utf8").trimEnd();
      }
      return content.includes("\0")
        ? null
        : clean(content.replace(/\r\n/g, "\n"));
    } catch {
      return "";
    }
  }
  function commit(ref: string): Snapshot {
    return {
      head: git("rev-parse", "--verify", "--end-of-options", ref + "^{commit}"),
      dirty: {},
      limited: false,
    };
  }
  function snapshot(): Snapshot {
    let head = "";
    try {
      head = commit("HEAD").head;
    } catch {}
    const files = [
      ...new Set([
        ...names("ls-files", "-zo", "--exclude-standard"),
        ...(head
          ? names("diff", "--no-renames", "--name-only", "-z", head, "--")
          : names("ls-files", "-z")),
      ]),
    ];
    return {
      head,
      dirty: Object.fromEntries(files.slice(0, 100).map((f) => [f, read(f)])),
      limited: files.length > 100,
    };
  }
  function compare(a: Snapshot, b: Snapshot) {
    let limited = a.limited || b.limited;
    const pieces: Piece[] = [];
    const files = new Set([
      ...Object.keys(a.dirty),
      ...Object.keys(b.dirty),
      ...(a.head === b.head
        ? []
        : a.head && b.head
          ? names(
              "diff",
              "--no-renames",
              "--name-only",
              "-z",
              a.head,
              b.head,
              "--",
            )
          : names("ls-tree", "-rz", "--name-only", a.head || b.head)),
    ]);
    const value = (s: Snapshot, f: string) =>
      Object.hasOwn(s.dirty, f)
        ? s.dirty[f]
        : s.limited
          ? null
          : s.head
            ? read(f, s.head)
            : "";
    for (const f of files) {
      if (pieces.length >= 60) {
        limited = true;
        break;
      }
      const old = value(a, f),
        next = value(b, f);
      if (old === null || next === null) {
        limited = true;
        continue;
      }
      if (old === next) continue;
      for (const h of structuredPatch(f, f, old, next, undefined, undefined, {
        context: Object.hasOwn(a.dirty, f) ? 0 : 2,
      }).hunks) {
        if (pieces.length >= 60) {
          limited = true;
          break;
        }
        const removed = h.newLines === 0;
        const lines = h.lines
          .filter((l) => l.startsWith(" ") || l.startsWith(removed ? "-" : "+"))
          .map((l) => l.slice(1));
        const patch = h.lines.join("\n");
        if (patch.length > 4000) limited = true;
        pieces.push({
          file: f,
          start: removed ? h.oldStart : h.newStart,
          removed,
          code: lines.join("\n").slice(0, 4000),
          patch: patch.slice(0, 4000),
        });
      }
    }
    return { pieces, limited };
  }
  function manual(ref?: string) {
    let before: Snapshot = { head: "", dirty: {}, limited: false };
    const after = ref ? commit(ref) : snapshot();
    if (ref) {
      try {
        before = commit(after.head + "^");
      } catch {}
    } else before.head = after.head;
    return compare(before, after);
  }
  return { root, snapshot, compare, manual };
}
