export function basename(dir) {
  return dir.split("/").pop() || dir;
}

export function getDisplayName(tab, allTabs) {
  if (tab.customName) return tab.customName;
  const base = basename(tab.directory);
  const sameNameTabs = allTabs.filter(
    (t) => !t.customName && basename(t.directory) === base,
  );
  if (sameNameTabs.length <= 1) return base;
  const index = sameNameTabs.indexOf(tab);
  return index === 0 ? base : `${base} (${index + 1})`;
}

export function filterED3(data) {
  const ESC = "\x1b";
  const ED2_ED3 = new RegExp(ESC + "\\[2J" + ESC + "\\[3J", "g");
  return data.replace(ED2_ED3, ESC + "[2J");
}

export function isEffectiveDangerous(shiftHeld, defaultDangerousMode) {
  return shiftHeld !== defaultDangerousMode;
}

const TIME_UNITS = [
  ["year", 365 * 24 * 60 * 60 * 1000],
  ["month", 30 * 24 * 60 * 60 * 1000],
  ["week", 7 * 24 * 60 * 60 * 1000],
  ["day", 24 * 60 * 60 * 1000],
  ["hour", 60 * 60 * 1000],
  ["minute", 60 * 1000],
];

export function humanizeTime(timestamp, now = Date.now()) {
  const elapsed = now - timestamp;
  for (const [unit, ms] of TIME_UNITS) {
    const count = Math.floor(elapsed / ms);
    if (count >= 1) return `${count} ${unit}${count === 1 ? "" : "s"} ago`;
  }
  return "just now";
}

export async function resolveLaunch(directory, launch, latestSessionId) {
  if (launch && launch.sessionId) {
    return { sessionId: launch.sessionId, resume: true };
  }
  if (launch && launch.continueLast) {
    const id = await latestSessionId(directory);
    if (id) return { sessionId: id, resume: true };
  }
  return { resume: false };
}
