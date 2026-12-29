# Changelog

All notable changes to this project will be documented in this file.

## [Unreleased]

## [3.9.1] - 2026-12-29

### Fixed
- Non-ASCII characters no longer show up as `_` when the app is launched from the Dock or Finder

## [3.9.0] - 2026-12-29

### Added
- Sessions now survive quitting the app. Each tab runs Claude inside a tmux session (`ccd-<session id>`); quitting only detaches, and relaunching reattaches to the live session. Closing a tab ends it. Requires tmux; without it tabs behave as before.
- The topbar shows "tmux not found — sessions won't persist after quit" when tmux isn't installed.

### Changed
- New workspaces open straight into `~/workspace` as "Untitled workspace", with the name selected for editing
- Double-click empty sidebar space to create a workspace
- The "You have active sessions" quit warning no longer appears when every open tab is tmux-backed, since quitting no longer ends them.

### Removed
- Workspace picker, and with it cloning from a URL, browsing past chats, recent workspaces, and the workspace directory setting

## [3.8.0] - 2026-10-26

### Added
- Workspace picker: press ⌥↵ (or ⌥-click) to open a workspace and continue its most recent Claude conversation.
- Workspace picker: press → on a workspace to browse its past chats, each labeled with its title and last activity (e.g. "3 days ago"). Type to filter, ↵ to resume, ← to go back.
- Tabs now keep their chat history: each tab is tied to a Claude session ID and resumes that conversation (`claude --resume <uuid>`) when the app relaunches or the tab is restarted.

### Changed
- New app icon: a cream retro computer with a glowing terminal prompt.

## [3.7.0] - 2026-06-25

### Added
- Cmd+N is now an alias for Cmd+T (open new tab picker).
- Picker pre-selects the `~/workspace` item on open — press Enter to jump straight in, or start typing to filter.

## [3.6.0] - 2026-06-22

### Added
- Workspace picker shows a pending GitHub shorthand hint (`⎘  org/`) as soon as a slash is typed; upgrades to a full "Clone repo into workspace" action once `org/repo` is complete.

### Fixed
- Tab no longer autocompletes "Browse…" into the picker search box.
- Browse option stays highlighted (selectable via Enter) when typing yields zero directory matches.

## [3.5.0] - 2026-05-21

### Added
- Workspace picker now shows a `~/workspace` shortcut below the home shortcut, but only if that directory exists on disk.
- Home shortcut label now shows the real directory name (e.g. `joseph.sak`) instead of the hardcoded `~ (Home)` string.
- Home path is now resolved via `$HOME` + `fs.realpathSync` so it always points to the real directory, never a symlink.

## [3.4.0] - 2026-05-20

### Added
- New "Skip Launch Confirmation" setting: when dangerous mode is your default, enable this to bypass the "Skip Permission Prompts?" dialog and open workspaces directly. The toggle is disabled and resets when dangerous mode is turned off.

### Fixed
- Workspace picker no longer duplicates the "Clone repo…" footer on each keystroke (footer would stack up and cover the UI, and persist across close/reopen).

## [3.3.0] - 2026-04-23

### Added
- Delete workspaces from the picker: right-click (or Cmd-click) a row for "Remove from recents" / "Move to Trash", or press Cmd+⌫ on the selected row to trash it directly. Trashing uses the system Trash (reversible).
- Clone a git repo from the workspace picker. Paste a git URL into the picker search, or pick the new "Clone repo…" footer action. Clones into the configured workspace directory and auto-opens the repo on success; shows a Retry / Close tab banner on failure. If the target folder already exists, the existing workspace opens instead.

## [3.2.0] - 2026-04-09

### Added
- Arrow key navigation between buttons in the dangerous mode confirmation dialog
- ARIA attributes on all modals (role=dialog, aria-modal), tab list (role=tablist), and close buttons (aria-label)
- Behavioral tests for pure utility functions (basename, getDisplayName, filterED3, isEffectiveDangerous)
- tsconfig.json for incremental TypeScript adoption (allowJs enabled)

### Changed
- Extracted directory picker into `picker.js` module (factory pattern with dependency injection)
- Extracted settings UI into `settings.js` module (factory pattern with callbacks)
- Extracted pure functions into `utils.js` module (basename, getDisplayName, filterED3, isEffectiveDangerous)
- Simplified ESLint renderer config from explicit file list to glob pattern
- app.js reduced from 1,176 to 877 lines

### Fixed
- `--surface2` CSS variable was undefined in all themes, causing invisible text on picker paths and empty state recents (now uses `--subtext0`)
- `fuzzy.js` missing from ESLint renderer ESM config
- `trackWorkspace` IPC handler could throw on corrupted session file (now wrapped in try/catch)

## [3.1.0] - 2026-04-09

### Added
- Hold Shift on the welcome page or workspace picker to toggle between standard and skip-permissions mode — visual transform shows which mode is active
- Picker shows dangerous mode styling (orange border, tinted selection) when opening in skip-permissions mode
- Welcome screen shows on startup instead of auto-opening the picker

### Changed
- Tab icons replaced with SVGs (drag handle dots, × close button) for pixel-perfect alignment
- Smooth ease transitions added throughout the app (tabs, buttons, picker, settings, topbar)
- Picker path text bumped from surface1 to surface2 for readability on selected items
- Tab vertical padding increased for more comfortable spacing

### Fixed
- Welcome screen now loads in dangerous theme when that's the default setting
- Picker border no longer causes layout jump when toggling dangerous mode
- Welcome screen recents have visible hover states in all modes (normal, dangerous, shift-toggled)
- Dangerous tab hover preserves tinted background instead of snapping to neutral
- Dangerous tab text brightens on hover and active states
- Escape/click-outside on dangerous confirmation just closes the dialog instead of launching a tab
- Redundant --terminal-font set removed from theme application
- Duplicate #picker-list li CSS rule blocks merged
- Bundled fonts now explicitly included in electron-builder files glob
- Release workflow: `${ext}` was expanded as empty shell variable instead of electron-builder template, producing artifacts without `.pkg` extension

## [3.0.1] - 2026-04-08

### Added
- Workspace picker hides dot directories (e.g. `.git`, `.config`) from the listing
- Home (`~`) item in picker gets distinct styling for visual clarity

### Fixed
- Home (`~`) color in picker was too dark — now uses full text color
- Tab drag handle was barely visible — lightened from subtext0 to subtext1

## [3.0.0] - 2026-04-08

### Added
- Dangerous mode launch — Cmd+Shift+T opens the picker and launches with `--dangerously-skip-permissions`, with a confirmation modal before every launch
- Default dangerous mode setting — toggle in Settings to swap Cmd+T / Cmd+Shift+T behavior (confirmation always shown)
- Dangerous tabs show orange-tinted UI in sidebar and topbar for clear visual distinction
- Dangerous mode state persisted per-tab across session save/restore
- "Change default mode in Settings" link in the confirmation modal
- claude-devtools integration — View > Open Claude DevTools (Cmd+Shift+D) launches the DevTools app if installed
- Tab drag-and-drop reordering powered by SortableJS with 150ms smooth animation
- Drag handle (⠿) appears on tab hover for reorder discoverability

### Fixed
- Tab rename: input now properly focused with text selected on double-click; clicking the input no longer reverts to non-editable state
- Active tab indicator changed from border-left to inset box-shadow (no layout shift when switching tabs)
- Welcome screen shortcut hints now readable (was same color as background)
- IPC options sanitized at trust boundary (defense-in-depth for pty:spawn)
- Escape key handlers consolidated into single priority-ordered listener (confirm modal → settings → picker)
- Empty state recent items now respect the dangerous mode default setting

### Removed
- Hover peek feature (inactive tab preview on hover)
- New-tab buttons (topbar + and sidebar +) — use Cmd+T instead
- Tab position counter in topbar (e.g. "2/2")

### Changed
- Tab drag-and-drop replaced custom HTML5 DnD with SortableJS library
- Dangerous mode accent color uses `color-mix()` for theme-aware orange (blends --error and --warning)

## [2.3.2] - 2026-04-06

### Fixed
- Existing users upgrading to 2.3.1+ now get JetBrainsMono Nerd Font added to their font settings automatically (previously only new installs had it)

## [2.3.1] - 2026-04-06

### Added
- JetBrainsMono Nerd Font bundled as an alternative terminal font
- Truecolor (24-bit RGB) support — sets `COLORTERM=truecolor` in the pty environment

## [2.3.0] - 2026-04-06

### Added
- Configurable themes — 5 built-in presets (Catppuccin Mocha, Dracula, Nord, Tokyo Night, Solarized Dark) with live switching
- Custom theme support — drop JSON theme files in `~/.config/claude-code-desktop/themes/`
- Font configuration — terminal font family and size configurable in settings
- MesloLGS Nerd Font bundled — works out of the box, no system install needed
- Nerd Font glyphs for tab close, new tab, and drag handle icons
- "Open Themes Folder" button in settings for easy custom theme management
- Theme and font preferences persist across sessions

### Changed
- All app chrome colors now use CSS custom properties (enables instant theme switching)
- BrowserWindow background color matches saved theme on launch
- Default terminal font changed from Menlo to MesloLGS Nerd Font (with Menlo fallback)

## [2.2.3] - 2026-04-02

### Added
- DevTools toggle (Cmd+Option+I) for debugging

### Fixed
- Fix terminal scrolling to top during long conversations by upgrading from `xterm` 5.3.0 to `@xterm/xterm` 5.5.0 and stripping ED3 erase-scrollback sequences from Claude's TUI repaint output
- DevTools shortcut (Cmd+Option+I) no longer captures keys globally — it now only works when the app window is focused

## [2.2.1] - 2026-04-01

### Fixed
- Clicking the "Follow" button now focuses the terminal, so you can immediately type or press keys without an extra click

## [2.2.0] - 2026-03-30

### Removed
- HTTP hooks system (hook server, hook config, settings.json hook injection) — was causing persistent hook errors in CLI sessions
- Native notifications (system alerts when Claude finishes or needs input)
- Status indicator dots (working/waiting states in sidebar, topbar, and peek panel)
- Tab close confirmation dialog — tabs now close immediately
- Hooks scope setting from settings UI

## [2.1.5] - 2026-03-28

### Fixed
- Hooks now properly uninstalled from settings files on app quit, preventing stale hook errors in CLI sessions

## [2.1.4] - 2026-03-28

### Fixed
- Hover peek now always scrolls to the bottom on hover

## [2.1.3] - 2026-03-28

### Fixed
- Directory picker horizontal scrolling caused by long paths (paths now truncate with ellipsis)
- Hover peek showing prompt box chrome, statusbar, and PR indicator lines (now truncates everything after Claude output)

## [2.1.2] - 2026-03-28

### Added
- Confirmation dialog when closing a tab with an active Claude session
- Confirmation dialog when quitting with active sessions running

## [2.1.1] - 2026-03-28

### Fixed
- Stale hooks left behind after app crash/restart now cleaned up on tab spawn
- Hook errors (PreToolUse, etc.) no longer occur when hook server from previous session is dead

### Changed
- Hover peek now omits Claude Code prompt area and statusbar (shows only meaningful output)
- Picker "Browse..." is now a sticky footer, always visible regardless of scroll position

## [2.1.0] - 2026-03-28

### Fixed
- Picker hover highlighting two items at once (section headers miscounted in selection index)
- Hover peek showing garbage text and escape sequences (now reads from xterm.js terminal buffer)
- Hover peek appearing after clicking a tab active (pending timeout now cancelled on switch)

### Changed
- Topbar now shows tab name, status dot, tab counter, and ~/shortened path
- Topbar reflects exited/warning state of active tab
- Active sidebar tab has blue left accent border
- Sidebar tabs have subtle separators for visual breathing room
- Sidebar tabs shift left on hover with micro-interaction
- Drag handle icon visible on tab hover for reorder discoverability
- Modal overlays (picker, settings) fade in smoothly
- Peek panel slides in from sidebar edge
- Status dots fade in with scale animation instead of popping
- Follow indicator has smooth background transition
- Buttons have refined hover scale and pressed states
- Distribution switched from DMG to PKG installer (auto-installs to /Applications)

## [2.0.1] - 2026-03-28

### Fixed
- ESLint `no-control-regex` CI failure — replaced regex literal with constructed RegExp to avoid lint suppression

### Added
- Pre-commit hooks via husky: runs lint, bundle, and tests before every commit (mirrors CI checks)

## [2.0.0] - 2026-03-28

### Added
- Settings UI (Cmd+,) with workspace directory and hooks scope configuration
- Hook-based Claude Code state detection via local HTTP server and Claude Code hooks API
- Sidebar status indicators: pulsing blue dot for working tabs, orange dot for tabs needing attention, dimmed strikethrough for exited tabs; idle tabs have no indicator (quiet by default)
- Hover peek: hover a sidebar tab for 500ms to preview the last 20 lines of terminal output in a floating panel
- Native macOS notifications when Claude finishes or needs input in a background tab (only when window is not focused)
- Empty state now shows recent workspaces directly, keyboard shortcut hints (Cmd+T, Cmd+,)
- Workspace picker section headers (Recent / All Workspaces) and directory paths alongside names

### Changed
- Closing the last tab returns to the empty state instead of quitting the app

## [1.5.0] - 2026-03-27

### Added
- Follow indicator at bottom-right of terminal: shows "Following ↓" (bold, white) when auto-scrolling with output, "Follow ↓" (muted) when user has scrolled up; click to jump back to bottom
- Tests for getCwd in pty-manager
- Tests for AWS auth module
- Tests for session save error reporting

### Removed
- Attention indicator feature (blue dot on background tabs)
- Broken scroll tracking bug fix code (atBottom flag, wheel-based scroll intent tracking, conditional scrollToBottom in onPtyData/switchTab/refitActiveTerminal) — replaced by xterm's native scroll behavior plus the follow indicator

### Fixed
- Command injection vulnerability in AWS profile name validation
- IPC input validation for paths, dimensions, and session data
- CWD polling interval now stops when no tabs are open
- Session save now reports success/failure status
- Explicit `script-src 'self'` in Content Security Policy

### Changed
- AWS auth extracted into configurable pre-spawn hook (aws-auth.js)
- Workspace directory is now configurable (defaults to ~/workspace)

## [1.4.1] - 2026-03-27

### Added
- Tab key autocompletes the selected item in workspace picker (instead of moving focus to other UI elements)

## [1.4.0] - 2026-03-18

### Fixed
- Attention indicator no longer falsely triggers on fresh tabs during startup (terminal auto-responses no longer count as user input)
- Attention indicator no longer clears when switching to the tab via keyboard shortcut (focus events from terminal no longer count as user input)

### Changed
- Attention indicator also triggers when app window loses focus during Claude output

### Added
- Fuzzy matching in workspace picker

## [1.3.2] - 2026-03-15

### Fixed
- Open OSC 8 hyperlinks in default browser without warning prompt
- Scroll stability during rapid terminal writes

### Added
- Cache AWS SSO auth per session and add Cmd+click links

## [1.3.1] - 2026-03-14

### Fixed
- Replace racy scroll snapshot with onScroll tracking, plus perf and DX improvements (#2)

## [1.3.0] - 2026-03-13

### Added
- Track working directory changes in tabs
- README with user-facing features and install instructions

### Fixed
- Restore scroll-to-bottom on PTY data writes
- Preserve terminal scroll position during refit and data writes

## [1.2.1] - 2026-03-12

### Added
- Draggable top bar showing active tab's directory path

### Fixed
- Terminal refit after first tab from empty state
- Terminal refit on new tab — double rAF for layout to settle

## [1.2.0] - 2026-03-11

### Added
- Empty state home screen with recent workspaces in picker
- Clean first launch — picker, escape fallback, replace home tab
- Show directory picker on first launch instead of home dir
- Auto AWS SSO login on launch

### Fixed
- Double-click tab name to rename now works
- save() merges with existing data to preserve recentWorkspaces
- load() with empty tabs no longer returns null
- Move AWS auth to main process, stop breaking PTY file descriptors
- Strip npm_ env vars to silence nvm warning, fix quit crash

## [1.1.3] - 2026-03-10

### Added
- Regression test for picker click-after-scroll fix

## [1.1.2] - 2026-03-09

### Fixed
- Match iTerm ANSI colors for readable status bar, fix picker click bug
- Opt into Node 24 for GitHub Actions to silence deprecation warnings

## [1.1.1] - 2026-03-08

### Fixed
- Use interactive login shell so claude is found in PATH
- Upgrade GitHub Actions to v5, drop Node 20 from CI

## [1.1.0] - 2026-03-07

### Added
- Release scripts and CLAUDE.md
- Install-app script and GitHub Releases workflow
- Test suite and GitHub Actions CI

### Fixed
- Packaging for macOS .app distribution

## [1.0.0] - 2026-03-06

### Added
- Initial implementation of Claude Code Desktop
- Multi-tab terminal sessions with xterm.js
- Workspace directory picker
- Session persistence across restarts
- Tab rename, reorder, and close
- Resizable sidebar
- Keyboard shortcuts (Cmd+T, Cmd+W, Cmd+1-9, Cmd+Shift+[/])
