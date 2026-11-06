import { describe, it, expect, vi } from "vitest";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { createRequire } from "module";

const require = createRequire(import.meta.url);
const { createManager } = require("../src/main/pty-manager");

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const read = (...p) => fs.readFileSync(path.join(__dirname, "..", ...p), "utf-8");
const mainSource = read("src", "main", "main.js");
const preloadSource = read("src", "preload", "preload.js");
const appSource = read("src", "renderer", "app.js");
const htmlSource = read("src", "renderer", "index.html");
const cssSource = read("src", "renderer", "styles.css");

describe("pty-manager persistent()", () => {
  it("is true when a tmux path is configured", () => {
    const m = createManager({ spawn: vi.fn() }, vi.fn(), vi.fn(), {
      tmuxPath: "/opt/homebrew/bin/tmux",
    });
    expect(m.persistent()).toBe(true);
  });

  it("is false when tmux is unavailable", () => {
    const m = createManager({ spawn: vi.fn() }, vi.fn(), vi.fn(), { tmuxPath: null });
    expect(m.persistent()).toBe(false);
  });

  it("is false with no config", () => {
    const m = createManager({ spawn: vi.fn() }, vi.fn(), vi.fn());
    expect(m.persistent()).toBe(false);
  });
});

describe("persistence note wiring", () => {
  it("main answers pty:persistence from the pty manager", () => {
    const h = mainSource.match(/ipcMain\.handle\(\s*"pty:persistence"[\s\S]*?\n\}\);/);
    expect(h).not.toBeNull();
    expect(h[0]).toContain("ptyManager.persistent()");
  });

  it("preload exposes getPersistence", () => {
    expect(preloadSource).toMatch(/getPersistence:[\s\S]*?"pty:persistence"/);
  });

  it("index.html has a hidden persistence note in the topbar", () => {
    expect(htmlSource).toMatch(/id="persistence-note"[^>]*class="[^"]*hidden/);
    expect(htmlSource).toContain("tmux");
  });

  it("init shows the note only when persistence is unavailable", () => {
    const init = appSource.match(/async function init\(\)\s*\{[\s\S]*?\n\}/);
    expect(init).not.toBeNull();
    expect(init[0]).toContain("getPersistence");
    expect(init[0]).toContain("persistence-note");
  });

  it("styles the note", () => {
    expect(cssSource).toContain("#persistence-note");
  });
});
