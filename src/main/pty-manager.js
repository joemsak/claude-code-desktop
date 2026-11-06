const pty = require("node-pty");
const os = require("os");
const fs = require("fs");
const { execSync } = require("child_process");
const { ensureAuth: defaultEnsureAuth } = require("./aws-auth");
const { isSessionId } = require("./claude-sessions");

function sessionFlag(options) {
  if (!options || !isSessionId(options.sessionId)) return "";
  const flag = options.resume ? "--resume" : "--session-id";
  return ` ${flag} ${options.sessionId}`;
}

const TMUX_CANDIDATES = [
  "/opt/homebrew/bin/tmux",
  "/usr/local/bin/tmux",
  "/usr/bin/tmux",
];

// Packaged Electron apps get a minimal PATH, so probe known install paths.
function findTmux(existsFn) {
  const exists = existsFn || fs.existsSync;
  return TMUX_CANDIDATES.find((p) => exists(p)) || null;
}

function tmuxSessionName(sessionId) {
  return `ccd-${sessionId}`;
}

function createManager(ptyModule, execModule, preSpawnHook, config) {
  const ptyLib = ptyModule || pty;
  const execFn = execModule || execSync;
  const onPreSpawn = preSpawnHook || defaultEnsureAuth;
  const tmuxPath = (config && config.tmuxPath) || null;
  const ptys = new Map();

  function spawn(tabId, directory, onData, onExit, options) {
    const cleanEnv = Object.fromEntries(
      Object.entries({ ...process.env, HOME: os.homedir() }).filter(
        ([k]) => !k.startsWith("npm_config_") && !k.startsWith("npm_"),
      ),
    );

    cleanEnv.COLORTERM = "truecolor";

    const customCommand = options && options.command;
    let ptyProcess;
    let tmuxSession = null;
    if (customCommand && customCommand.type === "git-clone") {
      ptyProcess = ptyLib.spawn(
        "git",
        ["clone", customCommand.url, customCommand.name],
        {
          name: "xterm-256color",
          cols: 80,
          rows: 24,
          cwd: directory,
          env: cleanEnv,
        },
      );
    } else {
      onPreSpawn(cleanEnv);
      const shell = process.env.SHELL || "/bin/zsh";
      const flag =
        options && options.dangerousMode
          ? " --dangerously-skip-permissions"
          : "";
      const cmd = `source ~/.zshrc 2>/dev/null; exec claude${flag}${sessionFlag(options)}`;
      const shellArgv = [shell, "-l", "-c", cmd];
      const spawnOpts = {
        name: "xterm-256color",
        cols: 80,
        rows: 24,
        cwd: directory,
        env: cleanEnv,
      };
      if (tmuxPath && options && isSessionId(options.sessionId)) {
        // -A attaches to the session if it survived an app quit, else creates it.
        tmuxSession = tmuxSessionName(options.sessionId);
        ptyProcess = ptyLib.spawn(
          tmuxPath,
          [
            "new-session", "-A", "-s", tmuxSession, "-c", directory,
            ...shellArgv,
            ";", "set-option", "-t", tmuxSession, "status", "off",
          ],
          spawnOpts,
        );
      } else {
        ptyProcess = ptyLib.spawn(shell, shellArgv.slice(1), spawnOpts);
      }
    }

    ptyProcess.onData((data) => onData(tabId, data));
    ptyProcess.onExit(({ exitCode }) => {
      ptys.delete(tabId);
      onExit(tabId, exitCode);
    });

    ptys.set(tabId, { process: ptyProcess, directory, tmuxSession });
    return ptyProcess;
  }

  function write(tabId, data) {
    const entry = ptys.get(tabId);
    if (entry) entry.process.write(data);
  }

  function resize(tabId, cols, rows) {
    const entry = ptys.get(tabId);
    if (entry) entry.process.resize(cols, rows);
  }

  // Closing a tab on purpose ends the tmux session too.
  function kill(tabId) {
    const entry = ptys.get(tabId);
    if (entry) {
      if (entry.tmuxSession) {
        try {
          execFn(`"${tmuxPath}" kill-session -t ${entry.tmuxSession}`, {
            timeout: 2000,
          });
        } catch {
          // session already gone
        }
      }
      entry.process.kill();
      ptys.delete(tabId);
    }
  }

  // Quitting the app only detaches tmux clients; the sessions keep running.
  function killAll() {
    for (const [, entry] of ptys) {
      entry.process.kill();
    }
    ptys.clear();
  }

  function getCwd(tabId) {
    const entry = ptys.get(tabId);
    if (!entry) return null;
    if (entry.tmuxSession) {
      try {
        const out = execFn(
          `"${tmuxPath}" display-message -p -t ${entry.tmuxSession} "#{pane_current_path}"`,
          { encoding: "utf-8", timeout: 2000 },
        );
        return String(out).trim() || null;
      } catch {
        return null;
      }
    }
    const pid = entry.process.pid;
    if (typeof pid !== "number" || pid < 1) return null;
    try {
      const output = execFn(
        `/usr/sbin/lsof -a -p ${pid} -d cwd -Fn 2>/dev/null`,
        { encoding: "utf-8", timeout: 2000 },
      );
      const match = output.match(/^n(.+)$/m);
      return match ? match[1] : null;
    } catch {
      return null;
    }
  }

  function persistent() {
    return !!tmuxPath;
  }

  // tmux-backed tabs survive quitting, so they don't warrant a quit warning.
  function hasActive() {
    for (const [, entry] of ptys) {
      if (!entry.tmuxSession) return true;
    }
    return false;
  }

  return {
    spawn,
    write,
    resize,
    kill,
    killAll,
    getCwd,
    hasActive,
    persistent,
  };
}

const defaultManager = createManager(undefined, undefined, undefined, {
  tmuxPath: findTmux(),
});

module.exports = {
  ...defaultManager,
  createManager,
  findTmux,
};
