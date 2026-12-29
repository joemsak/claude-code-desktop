// @vitest-environment happy-dom
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import fs from "fs";
import path from "path";

vi.mock("@xterm/xterm", () => ({
  Terminal: class {
    constructor() {
      this.cols = 80;
      this.rows = 24;
      this.options = {};
      this.buffer = { active: { viewportY: 0, baseY: 0 } };
    }
    loadAddon() {}
    open(wrapper) {
      this.element = document.createElement("div");
      this.textarea = document.createElement("textarea");
      this.element.appendChild(this.textarea);
      wrapper.appendChild(this.element);
    }
    focus() {
      this.textarea.focus();
    }
    onScroll() {}
    onData() {}
    write() {}
    writeln() {}
    clear() {}
    dispose() {}
  },
}));
vi.mock("@xterm/addon-fit", () => ({
  FitAddon: class {
    fit() {}
  },
}));
vi.mock("@xterm/addon-web-links", () => ({ WebLinksAddon: class {} }));
vi.mock("sortablejs", () => ({
  default: class {
    destroy() {}
  },
}));

const html = fs.readFileSync(
  path.join(process.cwd(), "src/renderer/index.html"),
  "utf-8",
);

let handlers;
let api;

async function boot(settings = {}) {
  vi.resetModules();
  document.body.innerHTML = html.match(/<body>([\s\S]*)<script/)[1];
  handlers = {};
  const on = (name) => (cb) => {
    handlers[name] = cb;
  };
  api = {
    spawnPty: vi.fn(),
    writePty: vi.fn(),
    resizePty: vi.fn(),
    killPty: vi.fn(),
    getPtyCwd: vi.fn(async () => null),
    getPersistence: vi.fn(async () => true),
    onPtyData: on("data"),
    onPtyExit: on("exit"),
    onNewTab: on("newTab"),
    onNewTabDangerous: on("newTabDangerous"),
    onCloseTab: on("closeTab"),
    onOpenSettings: on("openSettings"),
    rebuildMenu: vi.fn(),
    loadSettings: vi.fn(async () => settings),
    saveSettings: vi.fn(),
    listCustomThemes: vi.fn(async () => []),
    openThemesFolder: vi.fn(),
    saveSessions: vi.fn(),
    loadSessions: vi.fn(async () => null),
    getHomePath: vi.fn(async () => "/Users/me"),
    getWorkspacePath: vi.fn(async () => "/Users/me/workspace"),
    getWindowBounds: vi.fn(async () => null),
    openExternal: vi.fn(),
  };
  window.electronAPI = api;
  Object.defineProperty(document, "fonts", {
    configurable: true,
    value: { ready: Promise.resolve() },
  });
  await import("../src/renderer/app.js");
  await tick();
}

// Long enough for the double requestAnimationFrame in switchTab to run
const tick = () => new Promise((r) => setTimeout(r, 50));
const renameInput = () => document.querySelector("#tab-list .rename-input");
const names = () =>
  [...document.querySelectorAll("#tab-list .tab-name")].map(
    (n) => n.textContent,
  );
const dblclick = (el) =>
  el.dispatchEvent(new MouseEvent("dblclick", { bubbles: true }));
const press = (el, key) =>
  el.dispatchEvent(
    new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }),
  );

describe("new workspace", () => {
  beforeEach(() => boot());
  afterEach(() => tick());

  async function expectNewWorkspaceBeingNamed() {
    await tick();
    expect(api.spawnPty).toHaveBeenCalledWith(
      expect.any(String),
      "/Users/me/workspace",
      expect.objectContaining({ dangerousMode: false, resume: false }),
    );
    const input = renameInput();
    expect(input.value).toBe("Untitled workspace");
    expect(document.activeElement).toBe(input);
    expect(input.selectionStart).toBe(0);
    expect(input.selectionEnd).toBe(input.value.length);
  }

  it("opens on a new-tab shortcut and selects the name", async () => {
    handlers.newTab();
    await expectNewWorkspaceBeingNamed();
  });

  it("opens on double-clicking empty sidebar space", async () => {
    dblclick(document.getElementById("tab-list"));
    await expectNewWorkspaceBeingNamed();
  });

  it("opens from the welcome screen button", async () => {
    document.getElementById("empty-state-open-btn").click();
    await expectNewWorkspaceBeingNamed();
  });

  it("does not open when double-clicking an existing entry", async () => {
    handlers.newTab();
    await tick();
    dblclick(renameInput());
    dblclick(document.querySelector(".tab-entry"));
    await tick();
    expect(api.spawnPty).toHaveBeenCalledTimes(1);
  });

  it("saves the typed name on Enter and focuses the terminal", async () => {
    handlers.newTab();
    await tick();
    renameInput().value = "billing";
    press(renameInput(), "Enter");
    expect(names()).toEqual(["billing"]);
    expect(document.activeElement.tagName).toBe("TEXTAREA");
  });

  it("keeps the default name on Escape", async () => {
    handlers.newTab();
    await tick();
    renameInput().value = "discard me";
    press(renameInput(), "Escape");
    expect(names()).toEqual(["Untitled workspace"]);
  });

  it("keeps the rename input through a background sidebar render", async () => {
    handlers.newTab();
    await tick();
    const input = renameInput();
    handlers.exit(api.spawnPty.mock.calls[0][0], 1);
    expect(renameInput()).toBe(input);
  });

  it("keeps editing when the whole window loses focus", async () => {
    handlers.newTab();
    await tick();
    const input = renameInput();
    const hasFocus = vi.spyOn(document, "hasFocus").mockReturnValue(false);
    input.dispatchEvent(new FocusEvent("blur"));
    hasFocus.mockRestore();
    expect(renameInput()).toBe(input);
  });

  it("commits the current name when another workspace is opened", async () => {
    handlers.newTab();
    await tick();
    renameInput().value = "first";
    handlers.newTab();
    await tick();
    expect(renameInput().value).toBe("Untitled workspace");
    press(renameInput(), "Enter");
    expect(names()).toEqual(["first", "Untitled workspace"]);
  });

  it("closes cleanly while the name is being edited", async () => {
    handlers.newTab();
    await tick();
    handlers.closeTab();
    expect(names()).toEqual([]);
  });

  it("confirms before opening in dangerous mode", async () => {
    handlers.newTabDangerous();
    expect(api.spawnPty).not.toHaveBeenCalled();
    document.getElementById("confirm-dangerous-btn").click();
    await tick();
    expect(api.spawnPty).toHaveBeenCalledWith(
      expect.any(String),
      "/Users/me/workspace",
      expect.objectContaining({ dangerousMode: true }),
    );
    expect(document.activeElement).toBe(renameInput());
  });
});
