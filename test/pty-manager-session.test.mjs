import { describe, it, expect, vi } from "vitest";
import { createRequire } from "module";

const require = createRequire(import.meta.url);
const { createManager } = require("../src/main/pty-manager");

const ID = "11111111-1111-4111-8111-111111111111";

function spawnCmd(options) {
  const proc = { onData: vi.fn(), onExit: vi.fn() };
  const ptyModule = { spawn: vi.fn(() => proc) };
  const manager = createManager(ptyModule, vi.fn(), vi.fn());
  manager.spawn("tab", "/tmp", vi.fn(), vi.fn(), options);
  const [, args] = ptyModule.spawn.mock.calls[0];
  return args[2];
}

describe("pty-manager session flags", () => {
  it("passes --session-id for a fresh tab with a session id", () => {
    const cmd = spawnCmd({ sessionId: ID });
    expect(cmd).toMatch(new RegExp(`exec claude --session-id ${ID}$`));
  });

  it("passes --resume when resume is set", () => {
    const cmd = spawnCmd({ sessionId: ID, resume: true });
    expect(cmd).toMatch(new RegExp(`exec claude --resume ${ID}$`));
    expect(cmd).not.toContain("--session-id");
  });

  it("combines session flags with dangerous mode", () => {
    const cmd = spawnCmd({ sessionId: ID, resume: true, dangerousMode: true });
    expect(cmd).toContain("--dangerously-skip-permissions");
    expect(cmd).toContain(`--resume ${ID}`);
  });

  it("ignores a session id that is not a UUID", () => {
    const cmd = spawnCmd({ sessionId: "x; rm -rf ~", resume: true });
    expect(cmd).toMatch(/exec claude$/);
  });

  it("keeps plain claude when no session id is given", () => {
    const cmd = spawnCmd({});
    expect(cmd).toMatch(/exec claude$/);
  });
});
