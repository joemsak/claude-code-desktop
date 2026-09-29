import { describe, it, expect, vi } from "vitest";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { resolveLaunch } from "../src/renderer/utils.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const appSource = fs.readFileSync(
  path.join(__dirname, "..", "src", "renderer", "app.js"),
  "utf-8",
);
const ID = "11111111-1111-4111-8111-111111111111";

function fn(name) {
  const m = appSource.match(new RegExp(`function ${name}\\([\\s\\S]*?\\n\\}`));
  expect(m, `function ${name}`).not.toBeNull();
  return m[0];
}

describe("resolveLaunch", () => {
  it("returns a fresh launch for an empty request", async () => {
    const latest = vi.fn();
    expect(await resolveLaunch("/p", {}, latest)).toEqual({ resume: false });
    expect(latest).not.toHaveBeenCalled();
  });

  it("resumes a specific session id", async () => {
    expect(await resolveLaunch("/p", { sessionId: ID }, vi.fn())).toEqual({
      sessionId: ID,
      resume: true,
    });
  });

  it("continueLast resumes the latest session for the directory", async () => {
    const latest = vi.fn(async () => ID);
    expect(await resolveLaunch("/p", { continueLast: true }, latest)).toEqual({
      sessionId: ID,
      resume: true,
    });
    expect(latest).toHaveBeenCalledWith("/p");
  });

  it("continueLast starts fresh when there is no previous chat", async () => {
    const latest = vi.fn(async () => null);
    expect(await resolveLaunch("/p", { continueLast: true }, latest)).toEqual({
      resume: false,
    });
  });
});

describe("tab session wiring in app.js", () => {
  it("createTab assigns a session id and sends it with resume on spawn", () => {
    const code = fn("createTab");
    expect(code).toMatch(/sessionId:\s*options\.sessionId\s*\|\|\s*crypto\.randomUUID\(\)/);
    expect(code).toMatch(/spawnPty\([\s\S]*?sessionId:\s*tab\.sessionId[\s\S]*?resume:\s*!!options\.resume/);
  });

  it("saves each tab's sessionId", () => {
    expect(fn("saveSessionsNow")).toMatch(/sessionId:\s*t\.sessionId/);
  });

  it("restores tabs by resuming their saved session", () => {
    const code = fn("init");
    expect(code).toMatch(/sessionId:\s*tabData\.sessionId/);
    expect(code).toMatch(/resume:\s*!!tabData\.sessionId/);
  });

  it("restartTab resumes the tab's session", () => {
    const code = fn("restartTab");
    expect(code).toMatch(/sessionId:\s*tab\.sessionId/);
    expect(code).toMatch(/resume:\s*true/);
  });

  it("respawning into a cloned dir starts a new session", () => {
    expect(fn("respawnTabInDir")).toMatch(/tab\.sessionId\s*=\s*crypto\.randomUUID\(\)/);
  });

  it("picker selections go through openWorkspace with the launch request", () => {
    expect(appSource).toMatch(/onSelect:\s*\(directory,\s*launch\)\s*=>\s*openWorkspace\(directory,\s*launch/);
    expect(fn("openWorkspace")).toMatch(/resolveLaunch\(/);
  });

  it("dangerous confirmation keeps the pending launch request", () => {
    expect(fn("showDangerousConfirm")).toMatch(/pendingLaunch\s*=\s*launch/);
  });
});
