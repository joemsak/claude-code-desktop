import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'fs';
import path from 'path';
import os from 'os';
import { createRequire } from 'module';

const require = createRequire(import.meta.url);

const tmpDir = path.join(os.tmpdir(), 'claude-code-desktop-test-' + Date.now());
const configDir = path.join(tmpDir, '.config', 'claude-code-desktop');
const sessionFile = path.join(configDir, 'sessions.json');

// Use the factory to create a store pointing at our temp dir
const { createStore } = require('../src/main/session-store');
const store = createStore(tmpDir);

describe('session-store', () => {
  beforeEach(() => {
    fs.mkdirSync(configDir, { recursive: true });
  });

  afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  describe('load', () => {
    it('returns null when no session file exists', () => {
      expect(store.load()).toBeNull();
    });

    it('returns null when session file is corrupted JSON', () => {
      fs.writeFileSync(sessionFile, 'not json{{{');
      expect(store.load()).toBeNull();
    });

    it('returns null when session has wrong version', () => {
      fs.writeFileSync(sessionFile, JSON.stringify({ version: 99, tabs: [{ directory: tmpDir }] }));
      expect(store.load()).toBeNull();
    });

    it('loads session with empty tabs', () => {
      const data = { version: 1, tabs: [], recentWorkspaces: [{ path: '/foo', count: 3, lastUsed: 1 }] };
      fs.writeFileSync(sessionFile, JSON.stringify(data));
      const result = store.load();
      expect(result).not.toBeNull();
      expect(result.tabs).toEqual([]);
      expect(result.recentWorkspaces).toHaveLength(1);
    });

    it('returns null when tabs is not an array', () => {
      fs.writeFileSync(sessionFile, JSON.stringify({ version: 1, tabs: 'not-array' }));
      expect(store.load()).toBeNull();
    });

    it('loads valid session data', () => {
      const data = {
        version: 1,
        window: { x: 100, y: 200, width: 1200, height: 800 },
        sidebarWidth: 250,
        tabs: [{ directory: tmpDir, customName: null }],
        activeTabIndex: 0,
      };
      fs.writeFileSync(sessionFile, JSON.stringify(data));
      expect(store.load()).toEqual(data);
    });

    it('does not persist _originalDir from a previous load into saved data', () => {
      // Simulate: load finds a missing dir, adds _originalDir
      const data = {
        version: 1,
        tabs: [{ directory: '/nonexistent/path/xyz', customName: 'old-project' }],
        activeTabIndex: 0,
      };
      fs.writeFileSync(sessionFile, JSON.stringify(data));
      const loaded = store.load();
      expect(loaded.tabs[0]._originalDir).toBe('/nonexistent/path/xyz');

      // Now save the loaded data back — _originalDir should be stripped
      store.save(loaded);
      const reloaded = JSON.parse(fs.readFileSync(sessionFile, 'utf-8'));
      expect(reloaded.tabs[0]._originalDir).toBeUndefined();
    });

    it('falls back to home dir when tab directory does not exist', () => {
      const data = {
        version: 1,
        tabs: [{ directory: '/nonexistent/path/12345', customName: 'my-project' }],
        activeTabIndex: 0,
      };
      fs.writeFileSync(sessionFile, JSON.stringify(data));
      const result = store.load();
      expect(result.tabs[0].directory).toBe(tmpDir);
      expect(result.tabs[0].customName).toBe('my-project');
      expect(result.tabs[0]._originalDir).toBe('/nonexistent/path/12345');
    });

    it('preserves existing directories as-is', () => {
      const data = {
        version: 1,
        tabs: [{ directory: tmpDir, customName: null }],
        activeTabIndex: 0,
      };
      fs.writeFileSync(sessionFile, JSON.stringify(data));
      const result = store.load();
      expect(result.tabs[0].directory).toBe(tmpDir);
      expect(result.tabs[0]._originalDir).toBeUndefined();
    });
  });

  describe('save', () => {
    it('creates config directory and writes session file', () => {
      fs.rmSync(configDir, { recursive: true, force: true });
      const data = {
        version: 1,
        window: { x: 0, y: 0, width: 800, height: 600 },
        sidebarWidth: 200,
        tabs: [{ directory: tmpDir, customName: null }],
        activeTabIndex: 0,
      };
      store.save(data);
      expect(fs.existsSync(sessionFile)).toBe(true);
      const written = JSON.parse(fs.readFileSync(sessionFile, 'utf-8'));
      expect(written).toEqual(data);
    });

    it('overwrites existing session file', () => {
      store.save({ version: 1, tabs: [{ directory: '/a' }], activeTabIndex: 0 });
      store.save({ version: 1, tabs: [{ directory: '/b' }], activeTabIndex: 0 });
      const written = JSON.parse(fs.readFileSync(sessionFile, 'utf-8'));
      expect(written.tabs[0].directory).toBe('/b');
    });

    it('returns { success: true } on successful save', () => {
      const result = store.save({ version: 1, tabs: [], activeTabIndex: 0 });
      expect(result).toEqual({ success: true });
    });

    it('returns { success: false } when save fails', () => {
      const badStore = createStore('/proc/nonexistent');
      const result = badStore.save({ version: 1, tabs: [], activeTabIndex: 0 });
      expect(result.success).toBe(false);
      expect(result.error).toBeDefined();
    });
  });

  describe('DEFAULT_SESSION', () => {
    it('has empty tabs array so first launch shows the welcome screen', () => {
      expect(store.DEFAULT_SESSION.version).toBe(1);
      expect(store.DEFAULT_SESSION.tabs).toEqual([]);
      expect(store.DEFAULT_SESSION.activeTabIndex).toBe(0);
      expect(store.DEFAULT_SESSION.sidebarWidth).toBe(200);
    });

    it("has default theme of Catppuccin Mocha", () => {
      expect(store.DEFAULT_SESSION.theme).toBe("Catppuccin Mocha");
    });

    it("has default fontFamily with both Nerd Fonts", () => {
      expect(store.DEFAULT_SESSION.fontFamily).toContain("MesloLGS Nerd Font");
      expect(store.DEFAULT_SESSION.fontFamily).toContain("JetBrainsMono Nerd Font");
    });

    it("has default fontSize of 14", () => {
      expect(store.DEFAULT_SESSION.fontSize).toBe(14);
    });

    it('DEFAULT_SESSION includes defaultDangerousMode as false', () => {
      expect(store.DEFAULT_SESSION.defaultDangerousMode).toBe(false);
    });
  });

  describe('settings loading', () => {

    it("load migrates old default fontFamily to include JetBrainsMono", () => {
      const oldDefault = '"MesloLGS Nerd Font", Menlo, Monaco, "Courier New", monospace';
      const data = { version: 1, tabs: [], fontFamily: oldDefault };
      fs.writeFileSync(sessionFile, JSON.stringify(data));
      const result = store.load();
      expect(result.fontFamily).toContain("JetBrainsMono Nerd Font");
      expect(result.fontFamily).toContain("MesloLGS Nerd Font");
    });

    it("load does not alter custom fontFamily values", () => {
      const data = { version: 1, tabs: [], fontFamily: "Fira Code, monospace" };
      fs.writeFileSync(sessionFile, JSON.stringify(data));
      const result = store.load();
      expect(result.fontFamily).toBe("Fira Code, monospace");
    });

    it("load returns saved theme and font settings", () => {
      const data = {
        version: 1,
        tabs: [],
        theme: "Dracula",
        fontFamily: "Fira Code",
        fontSize: 16,
      };
      fs.writeFileSync(sessionFile, JSON.stringify(data));
      const result = store.load();
      expect(result.theme).toBe("Dracula");
      expect(result.fontFamily).toBe("Fira Code");
      expect(result.fontSize).toBe(16);
    });
  });
});
