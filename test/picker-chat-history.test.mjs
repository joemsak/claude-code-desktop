// @vitest-environment happy-dom
import { describe, it, expect, vi, beforeEach } from "vitest";
import { createPicker } from "../src/renderer/picker.js";

const ID_NEW = "11111111-1111-4111-8111-111111111111";
const ID_OLD = "22222222-2222-4222-8222-222222222222";
const DAY = 24 * 60 * 60 * 1000;

function setupDom() {
  document.body.innerHTML = `
    <div id="picker-overlay" class="hidden">
      <div id="picker-modal">
        <input id="picker-search" />
        <ul id="picker-list"></ul>
      </div>
    </div>
  `;
  return {
    overlay: document.getElementById("picker-overlay"),
    modal: document.getElementById("picker-modal"),
    search: document.getElementById("picker-search"),
    list: document.getElementById("picker-list"),
  };
}

function makePicker() {
  const dom = setupDom();
  const now = Date.now();
  const electronAPI = {
    listWorkspaceDirs: vi.fn(async () => [{ name: "foo", path: "/w/foo" }]),
    getRecentWorkspaces: vi.fn(async () => []),
    parseGitUrl: vi.fn(async () => ({ valid: false })),
    listClaudeSessions: vi.fn(async () => [
      { id: ID_NEW, title: "add continue option", lastActivity: now - 2 * 60 * 1000 },
      { id: ID_OLD, title: "fix tab rename bug", lastActivity: now - 3 * DAY },
    ]),
  };
  const deps = {
    onSelect: vi.fn(),
    onSelectDangerous: vi.fn(),
    onClone: vi.fn(),
    onClose: vi.fn(),
  };
  const picker = createPicker({
    dom,
    electronAPI,
    basename: (p) => p.split("/").pop(),
    getHomePath: () => "/home/user",
    getActiveTab: () => null,
    ...deps,
  });
  return { picker, dom, electronAPI, ...deps };
}

async function flush() {
  await new Promise((r) => setTimeout(r, 0));
}

function key(search, k, extra = {}) {
  search.dispatchEvent(
    new KeyboardEvent("keydown", { key: k, bubbles: true, cancelable: true, ...extra }),
  );
}

async function selectFoo(dom) {
  dom.search.value = "foo";
  dom.search.dispatchEvent(new Event("input"));
  await flush();
}

describe("picker continue (Alt+Enter)", () => {
  beforeEach(() => {
    document.body.innerHTML = "";
  });

  it("plain Enter still launches with no session options", async () => {
    const { picker, dom, onSelect } = makePicker();
    await picker.open();
    await selectFoo(dom);
    key(dom.search, "Enter");
    await flush();
    expect(onSelect).toHaveBeenCalledWith("/w/foo", {});
  });

  it("Alt+Enter launches the workspace with continueLast", async () => {
    const { picker, dom, onSelect } = makePicker();
    await picker.open();
    await selectFoo(dom);
    key(dom.search, "Enter", { altKey: true });
    await flush();
    expect(onSelect).toHaveBeenCalledWith("/w/foo", { continueLast: true });
  });

  it("Alt+Enter in dangerous mode routes to onSelectDangerous with continueLast", async () => {
    const { picker, dom, onSelectDangerous } = makePicker();
    await picker.open(true);
    await selectFoo(dom);
    key(dom.search, "Enter", { altKey: true });
    await flush();
    expect(onSelectDangerous).toHaveBeenCalledWith("/w/foo", { continueLast: true });
  });

  it("Alt+click launches with continueLast", async () => {
    const { picker, dom, onSelect } = makePicker();
    await picker.open();
    await selectFoo(dom);
    const li = dom.list.querySelector("li:not(.picker-section-header)");
    li.dispatchEvent(new MouseEvent("click", { altKey: true, bubbles: true }));
    await flush();
    expect(onSelect).toHaveBeenCalledWith("/w/foo", { continueLast: true });
  });

  it("shows a hint footer for continue and chats", async () => {
    const { picker } = makePicker();
    await picker.open();
    const hint = document.getElementById("picker-hint");
    expect(hint).not.toBeNull();
    expect(hint.textContent).toContain("continue");
    expect(hint.textContent).toContain("chats");
  });
});

describe("picker chat history (→)", () => {
  beforeEach(() => {
    document.body.innerHTML = "";
  });

  async function openChats() {
    const ctx = makePicker();
    await ctx.picker.open();
    await selectFoo(ctx.dom);
    ctx.dom.search.setSelectionRange(3, 3);
    key(ctx.dom.search, "ArrowRight");
    await flush();
    return ctx;
  }

  it("lists past chats for the selected workspace", async () => {
    const { dom, electronAPI } = await openChats();
    expect(electronAPI.listClaudeSessions).toHaveBeenCalledWith("/w/foo");
    const rows = dom.list.querySelectorAll("li.picker-chat");
    expect(rows.length).toBe(2);
    expect(rows[0].textContent).toContain("add continue option");
  });

  it("shows humanized last-activity times on each chat", async () => {
    const { dom } = await openChats();
    const times = [...dom.list.querySelectorAll("li.picker-chat .picker-time")].map(
      (el) => el.textContent,
    );
    expect(times).toEqual(["2 minutes ago", "3 days ago"]);
  });

  it("Enter resumes the selected chat by session id", async () => {
    const { dom, onSelect } = await openChats();
    key(dom.search, "ArrowDown");
    key(dom.search, "Enter");
    await flush();
    expect(onSelect).toHaveBeenCalledWith("/w/foo", { sessionId: ID_OLD });
  });

  it("filters chats by title as you type", async () => {
    const { dom } = await openChats();
    dom.search.value = "rename";
    dom.search.dispatchEvent(new Event("input"));
    await flush();
    const rows = dom.list.querySelectorAll("li.picker-chat");
    expect(rows.length).toBe(1);
    expect(rows[0].textContent).toContain("fix tab rename bug");
  });

  it("ArrowLeft on an empty search goes back to workspaces", async () => {
    const { dom } = await openChats();
    key(dom.search, "ArrowLeft");
    await flush();
    expect(dom.list.querySelectorAll("li.picker-chat").length).toBe(0);
    expect(dom.list.textContent).toContain("foo");
  });

  it("shows an empty message when the workspace has no chats", async () => {
    const ctx = makePicker();
    ctx.electronAPI.listClaudeSessions.mockResolvedValue([]);
    await ctx.picker.open();
    await selectFoo(ctx.dom);
    ctx.dom.search.setSelectionRange(3, 3);
    key(ctx.dom.search, "ArrowRight");
    await flush();
    expect(ctx.dom.list.textContent).toContain("No past chats");
    key(ctx.dom.search, "Enter");
    await flush();
    expect(ctx.onSelect).not.toHaveBeenCalled();
  });

  it("ArrowRight does not open chats while the caret is mid-text", async () => {
    const { picker, dom, electronAPI } = makePicker();
    await picker.open();
    await selectFoo(dom);
    dom.search.setSelectionRange(1, 1);
    key(dom.search, "ArrowRight");
    await flush();
    expect(electronAPI.listClaudeSessions).not.toHaveBeenCalled();
  });
});
