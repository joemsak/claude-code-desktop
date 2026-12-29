import { describe, it, expect } from "vitest";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const appSource = fs.readFileSync(
  path.join(__dirname, "..", "src", "renderer", "app.js"),
  "utf-8",
);
function fn(name) {
  const m = appSource.match(new RegExp(`function ${name}\\([\\s\\S]*?\\n\\}`));
  expect(m, `function ${name}`).not.toBeNull();
  return m[0];
}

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
});
