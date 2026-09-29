import { describe, it, expect } from "vitest";
import { humanizeTime } from "../src/renderer/utils.js";

const NOW = Date.UTC(2026, 8, 29, 12, 0, 0);
const SEC = 1000;
const MIN = 60 * SEC;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;

describe("humanizeTime", () => {
  it("says just now for under a minute", () => {
    expect(humanizeTime(NOW - 30 * SEC, NOW)).toBe("just now");
  });

  it("treats future timestamps as just now", () => {
    expect(humanizeTime(NOW + 5 * MIN, NOW)).toBe("just now");
  });

  it("uses singular units", () => {
    expect(humanizeTime(NOW - 1 * MIN, NOW)).toBe("1 minute ago");
    expect(humanizeTime(NOW - 1 * HOUR, NOW)).toBe("1 hour ago");
    expect(humanizeTime(NOW - 1 * DAY, NOW)).toBe("1 day ago");
  });

  it("uses plural minutes, hours, days", () => {
    expect(humanizeTime(NOW - 5 * MIN, NOW)).toBe("5 minutes ago");
    expect(humanizeTime(NOW - 3 * HOUR, NOW)).toBe("3 hours ago");
    expect(humanizeTime(NOW - 3 * DAY, NOW)).toBe("3 days ago");
  });

  it("switches to weeks at 7 days", () => {
    expect(humanizeTime(NOW - 7 * DAY, NOW)).toBe("1 week ago");
    expect(humanizeTime(NOW - 20 * DAY, NOW)).toBe("2 weeks ago");
  });

  it("switches to months at 30 days and years at 365", () => {
    expect(humanizeTime(NOW - 45 * DAY, NOW)).toBe("1 month ago");
    expect(humanizeTime(NOW - 200 * DAY, NOW)).toBe("6 months ago");
    expect(humanizeTime(NOW - 800 * DAY, NOW)).toBe("2 years ago");
  });
});
