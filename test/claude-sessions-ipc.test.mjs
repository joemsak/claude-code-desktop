import { describe, it, expect } from "vitest";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const read = (...p) => fs.readFileSync(path.join(__dirname, "..", ...p), "utf-8");
const mainSource = read("src", "main", "main.js");
const preloadSource = read("src", "preload", "preload.js");

function spawnHandler() {
  const m = mainSource.match(/ipcMain\.on\("pty:spawn"[\s\S]*?\n\}\);/);
  expect(m).not.toBeNull();
  return m[0];
}

describe("claude session IPC", () => {
  it("pty:spawn resolves the session through resolveSpawnSession", () => {
    expect(spawnHandler()).toMatch(/resolveSpawnSession\(/);
  });

  it("pty:spawn forwards sessionId and resume to the pty manager", () => {
    const handler = spawnHandler();
    expect(handler).toMatch(/sessionId/);
    expect(handler).toMatch(/resume/);
  });

  it("registers claude-sessions:list and claude-sessions:latest handlers", () => {
    expect(mainSource).toMatch(/ipcMain\.handle\(\s*"claude-sessions:list"/);
    expect(mainSource).toMatch(/ipcMain\.handle\(\s*"claude-sessions:latest"/);
  });

  it("rejects relative directories in the session handlers", () => {
    const list = mainSource.match(
      /ipcMain\.handle\(\s*"claude-sessions:list"[\s\S]*?\n\}\);/,
    );
    expect(list[0]).toMatch(/path\.isAbsolute/);
  });

  it("exposes listClaudeSessions and latestClaudeSession in preload", () => {
    expect(preloadSource).toMatch(
      /listClaudeSessions:[\s\S]*?"claude-sessions:list"/,
    );
    expect(preloadSource).toMatch(
      /latestClaudeSession:[\s\S]*?"claude-sessions:latest"/,
    );
  });
});
