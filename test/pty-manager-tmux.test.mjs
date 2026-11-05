import { describe, it, expect, vi } from "vitest";
import { createRequire } from "module";

const require = createRequire(import.meta.url);
const { createManager, findTmux } = require("../src/main/pty-manager");

const ID = "11111111-1111-4111-8111-111111111111";
const TMUX = "/opt/homebrew/bin/tmux";

function setup({ tmuxPath = TMUX, exec } = {}) {
  const proc = {
    pid: 4242,
    onData: vi.fn(),
    onExit: vi.fn(),
    write: vi.fn(),
    resize: vi.fn(),
    kill: vi.fn(),
  };
  const ptyModule = { spawn: vi.fn(() => proc) };
  const execFn = exec || vi.fn(() => "");
  const manager = createManager(ptyModule, execFn, vi.fn(), { tmuxPath });
  return { manager, ptyModule, proc, execFn };
}

describe("findTmux", () => {
  it("returns the first candidate path that exists", () => {
    const exists = vi.fn((p) => p === "/usr/local/bin/tmux");
    expect(findTmux(exists)).toBe("/usr/local/bin/tmux");
  });

  it("returns null when tmux is not installed", () => {
    expect(findTmux(() => false)).toBeNull();
  });
});

describe("pty-manager tmux persistence", () => {
  it("runs claude inside a named tmux session that attaches if it exists", () => {
    const { manager, ptyModule } = setup();
    manager.spawn("tab", "/work/proj", vi.fn(), vi.fn(), { sessionId: ID });
    const [file, args, opts] = ptyModule.spawn.mock.calls[0];
    expect(file).toBe(TMUX);
    expect(args.slice(0, 6)).toEqual([
      "new-session", "-A", "-s", `ccd-${ID}`, "-c", "/work/proj",
    ]);
    expect(args.join(" ")).toContain(`exec claude --session-id ${ID}`);
    expect(opts.cwd).toBe("/work/proj");
  });

  it("keeps the tmux session invisible: status bar off", () => {
    const { manager, ptyModule } = setup();
    manager.spawn("tab", "/work/proj", vi.fn(), vi.fn(), { sessionId: ID });
    const args = ptyModule.spawn.mock.calls[0][1];
    const i = args.indexOf("set-option");
    expect(i).toBeGreaterThan(-1);
    expect(args.slice(i, i + 5)).toEqual([
      "set-option", "-t", `ccd-${ID}`, "status", "off",
    ]);
  });

  it("falls back to a direct spawn when tmux is unavailable", () => {
    const { manager, ptyModule } = setup({ tmuxPath: null });
    manager.spawn("tab", "/work/proj", vi.fn(), vi.fn(), { sessionId: ID });
    expect(ptyModule.spawn.mock.calls[0][0]).not.toBe(TMUX);
    expect(ptyModule.spawn.mock.calls[0][1].join(" ")).toContain("exec claude");
  });

  it("falls back to a direct spawn when there is no session id", () => {
    const { manager, ptyModule } = setup();
    manager.spawn("tab", "/work/proj", vi.fn(), vi.fn(), {});
    expect(ptyModule.spawn.mock.calls[0][0]).not.toBe(TMUX);
  });

  it("does not wrap git-clone tabs in tmux", () => {
    const { manager, ptyModule } = setup();
    manager.spawn("tab", "/work", vi.fn(), vi.fn(), {
      sessionId: ID,
      command: { type: "git-clone", url: "https://example.com/r.git", name: "r" },
    });
    expect(ptyModule.spawn.mock.calls[0][0]).toBe("git");
  });

  it("killAll detaches the client without ending the tmux session", () => {
    const { manager, proc, execFn } = setup();
    manager.spawn("tab", "/work", vi.fn(), vi.fn(), { sessionId: ID });
    manager.killAll();
    expect(proc.kill).toHaveBeenCalled();
    const ran = execFn.mock.calls.map((c) => c[0]).join("\n");
    expect(ran).not.toContain("kill-session");
  });

  it("kill ends the tmux session so a closed tab really stops", () => {
    const { manager, execFn } = setup();
    manager.spawn("tab", "/work", vi.fn(), vi.fn(), { sessionId: ID });
    manager.kill("tab");
    const ran = execFn.mock.calls.map((c) => c[0]).join("\n");
    expect(ran).toContain(`kill-session -t ccd-${ID}`);
  });

  it("does not count tmux-backed tabs as active (quitting loses nothing)", () => {
    const { manager } = setup();
    manager.spawn("tab", "/work", vi.fn(), vi.fn(), { sessionId: ID });
    expect(manager.hasActive()).toBe(false);
  });

  it("still counts direct-spawned tabs as active", () => {
    const { manager } = setup({ tmuxPath: null });
    manager.spawn("tab", "/work", vi.fn(), vi.fn(), { sessionId: ID });
    expect(manager.hasActive()).toBe(true);
  });

  it("reads cwd from the tmux pane, not the attach client", () => {
    const exec = vi.fn((cmd) =>
      cmd.includes("pane_current_path") ? "/work/proj/sub\n" : "",
    );
    const { manager } = setup({ exec });
    manager.spawn("tab", "/work/proj", vi.fn(), vi.fn(), { sessionId: ID });
    expect(manager.getCwd("tab")).toBe("/work/proj/sub");
    const cmd = exec.mock.calls.map((c) => c[0]).find((c) => c.includes("pane_current_path"));
    expect(cmd).toContain(`-t ccd-${ID}`);
  });
});
