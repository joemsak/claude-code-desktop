import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { createRequire } from "module";
import fs from "fs";
import os from "os";
import path from "path";

const require = createRequire(import.meta.url);
const {
  createSessionIndex,
  projectDirName,
  isSessionId,
} = require("../src/main/claude-sessions");

const ID_A = "11111111-1111-4111-8111-111111111111";
const ID_B = "22222222-2222-4222-8222-222222222222";
const ID_C = "33333333-3333-4333-8333-333333333333";

function line(obj) {
  return JSON.stringify(obj) + "\n";
}

describe("projectDirName", () => {
  it("replaces every non-alphanumeric character with a dash", () => {
    expect(projectDirName("/Users/joseph.sak/workspace/claude-code-desktop")).toBe(
      "-Users-joseph-sak-workspace-claude-code-desktop",
    );
  });

  it("encodes underscores and spaces too", () => {
    expect(projectDirName("/a/my_proj dir")).toBe("-a-my-proj-dir");
  });
});

describe("isSessionId", () => {
  it("accepts a UUID", () => {
    expect(isSessionId(ID_A)).toBe(true);
  });

  it("rejects shell metacharacters and non-strings", () => {
    expect(isSessionId(`${ID_A}; rm -rf ~`)).toBe(false);
    expect(isSessionId("abc")).toBe(false);
    expect(isSessionId(null)).toBe(false);
  });
});

describe("createSessionIndex", () => {
  let home, projDir, index;
  const cwd = "/Users/me/workspace/proj";

  function writeSession(id, lines, mtimeMs) {
    const file = path.join(projDir, `${id}.jsonl`);
    fs.writeFileSync(file, lines.map(line).join(""));
    const t = new Date(mtimeMs);
    fs.utimesSync(file, t, t);
  }

  beforeEach(() => {
    home = fs.mkdtempSync(path.join(os.tmpdir(), "ccd-sessions-"));
    projDir = path.join(home, ".claude", "projects", projectDirName(cwd));
    fs.mkdirSync(projDir, { recursive: true });
    index = createSessionIndex(home);
  });

  afterEach(() => {
    fs.rmSync(home, { recursive: true, force: true });
  });

  it("returns an empty list when the project has no sessions dir", () => {
    expect(index.listSessions("/nowhere")).toEqual([]);
  });

  it("lists sessions newest first with lastActivity from mtime", () => {
    writeSession(ID_A, [{ type: "ai-title", aiTitle: "Older" }], 1_000_000);
    writeSession(ID_B, [{ type: "ai-title", aiTitle: "Newer" }], 2_000_000);
    const list = index.listSessions(cwd);
    expect(list.map((s) => s.id)).toEqual([ID_B, ID_A]);
    expect(list[0].lastActivity).toBe(2_000_000);
  });

  it("uses the last ai-title when several exist", () => {
    writeSession(
      ID_A,
      [
        { type: "ai-title", aiTitle: "First guess" },
        { type: "ai-title", aiTitle: "Better title" },
      ],
      1_000_000,
    );
    expect(index.listSessions(cwd)[0].title).toBe("Better title");
  });

  it("falls back to the first user prompt text", () => {
    writeSession(
      ID_A,
      [
        { type: "user", message: { role: "user", content: "fix the tab bug" } },
        { type: "user", message: { role: "user", content: "later prompt" } },
      ],
      1_000_000,
    );
    expect(index.listSessions(cwd)[0].title).toBe("fix the tab bug");
  });

  it("reads user prompt text from content blocks", () => {
    writeSession(
      ID_A,
      [
        {
          type: "user",
          message: {
            role: "user",
            content: [{ type: "text", text: "block prompt" }],
          },
        },
      ],
      1_000_000,
    );
    expect(index.listSessions(cwd)[0].title).toBe("block prompt");
  });

  it("skips meta entries and slash-command wrappers when picking a prompt", () => {
    writeSession(
      ID_A,
      [
        { type: "user", isMeta: true, message: { content: "meta caveat" } },
        { type: "user", message: { content: "<command-name>/model</command-name>" } },
        { type: "user", message: { content: "<local-command-stdout>ok</local-command-stdout>" } },
        { type: "user", message: { content: "the real question" } },
      ],
      1_000_000,
    );
    expect(index.listSessions(cwd)[0].title).toBe("the real question");
  });

  it("falls back to Untitled chat and tolerates malformed lines", () => {
    const file = path.join(projDir, `${ID_A}.jsonl`);
    fs.writeFileSync(file, "not json\n{\n");
    expect(index.listSessions(cwd)[0].title).toBe("Untitled chat");
  });

  it("ignores non-uuid files and directories", () => {
    writeSession(ID_A, [], 1_000_000);
    fs.writeFileSync(path.join(projDir, "notes.jsonl"), "");
    fs.mkdirSync(path.join(projDir, ID_B));
    expect(index.listSessions(cwd).map((s) => s.id)).toEqual([ID_A]);
  });

  it("latestSessionId returns the newest id or null", () => {
    expect(index.latestSessionId(cwd)).toBeNull();
    writeSession(ID_A, [], 1_000_000);
    writeSession(ID_C, [], 3_000_000);
    expect(index.latestSessionId(cwd)).toBe(ID_C);
  });

  it("sessionExists checks for the session file", () => {
    writeSession(ID_A, [], 1_000_000);
    expect(index.sessionExists(cwd, ID_A)).toBe(true);
    expect(index.sessionExists(cwd, ID_B)).toBe(false);
    expect(index.sessionExists(cwd, "../../etc/passwd")).toBe(false);
  });
});

describe("resolveSpawnSession", () => {
  const { resolveSpawnSession } = require("../src/main/claude-sessions");
  const index = { sessionExists: (_cwd, id) => id === ID_A };

  it("keeps resume when the session file exists", () => {
    expect(resolveSpawnSession(index, "/p", { sessionId: ID_A, resume: true }))
      .toEqual({ sessionId: ID_A, resume: true });
  });

  it("falls back to a fresh session with the same id when the file is missing", () => {
    expect(resolveSpawnSession(index, "/p", { sessionId: ID_B, resume: true }))
      .toEqual({ sessionId: ID_B, resume: false });
  });

  it("drops invalid ids entirely", () => {
    expect(resolveSpawnSession(index, "/p", { sessionId: "bad", resume: true }))
      .toEqual({ sessionId: null, resume: false });
  });
});
