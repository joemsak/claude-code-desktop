const fs = require("fs");
const path = require("path");
const os = require("os");

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const UNTITLED = "Untitled chat";

function isSessionId(value) {
  return typeof value === "string" && UUID_RE.test(value);
}

// Mirrors how Claude Code names per-project folders under ~/.claude/projects
function projectDirName(cwd) {
  return cwd.replace(/[^a-zA-Z0-9]/g, "-");
}

function promptText(content) {
  if (typeof content === "string") return content;
  if (Array.isArray(content)) {
    const block = content.find((b) => b && b.type === "text" && b.text);
    return block ? block.text : null;
  }
  return null;
}

function readTitle(file) {
  let aiTitle = null;
  let firstPrompt = null;
  let data;
  try {
    data = fs.readFileSync(file, "utf-8");
  } catch {
    return UNTITLED;
  }
  for (const raw of data.split("\n")) {
    if (!raw) continue;
    let entry;
    try {
      entry = JSON.parse(raw);
    } catch {
      continue;
    }
    if (entry.type === "ai-title" && entry.aiTitle) {
      aiTitle = entry.aiTitle;
    } else if (
      !firstPrompt &&
      entry.type === "user" &&
      !entry.isMeta &&
      entry.message
    ) {
      const text = (promptText(entry.message.content) || "").trim();
      // Slash commands and their output are stored as XML-tagged user turns
      if (text && !text.startsWith("<")) firstPrompt = text.split("\n")[0];
    }
  }
  return aiTitle || firstPrompt || UNTITLED;
}

function createSessionIndex(homeDir) {
  const projectsRoot = path.join(homeDir || os.homedir(), ".claude", "projects");

  function dirFor(cwd) {
    return path.join(projectsRoot, projectDirName(cwd));
  }

  function sessionFiles(cwd) {
    const dir = dirFor(cwd);
    let names;
    try {
      names = fs.readdirSync(dir);
    } catch {
      return [];
    }
    const files = [];
    for (const name of names) {
      if (!name.endsWith(".jsonl")) continue;
      const id = name.slice(0, -".jsonl".length);
      if (!isSessionId(id)) continue;
      const file = path.join(dir, name);
      try {
        const stat = fs.statSync(file);
        if (stat.isFile()) files.push({ id, file, lastActivity: stat.mtimeMs });
      } catch {
        /* vanished between readdir and stat */
      }
    }
    return files.sort((a, b) => b.lastActivity - a.lastActivity);
  }

  function listSessions(cwd) {
    return sessionFiles(cwd).map(({ id, file, lastActivity }) => ({
      id,
      title: readTitle(file),
      lastActivity,
    }));
  }

  function latestSessionId(cwd) {
    const [latest] = sessionFiles(cwd);
    return latest ? latest.id : null;
  }

  function sessionExists(cwd, id) {
    if (!isSessionId(id)) return false;
    return fs.existsSync(path.join(dirFor(cwd), `${id}.jsonl`));
  }

  return { listSessions, latestSessionId, sessionExists };
}

// Unwritten chats can't be resumed; reuse the id so later restores still match.
function resolveSpawnSession(index, cwd, { sessionId, resume }) {
  if (!isSessionId(sessionId)) return { sessionId: null, resume: false };
  return {
    sessionId,
    resume: !!resume && index.sessionExists(cwd, sessionId),
  };
}

module.exports = {
  createSessionIndex,
  projectDirName,
  isSessionId,
  resolveSpawnSession,
};
