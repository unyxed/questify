import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { dayFromNumber, dayNumber, makeDayOf } from "./days";

describe("dayNumber / dayFromNumber", () => {
  it("anchors the epoch and handles leap days", () => {
    expect(dayNumber("1970-01-01")).toBe(0);
    expect(dayNumber("1970-01-02")).toBe(1);
    expect(dayNumber("2024-03-01") - dayNumber("2024-02-28")).toBe(2); // 2024 is a leap year
    expect(dayNumber("2026-03-01") - dayNumber("2026-02-28")).toBe(1);
    expect(dayFromNumber(dayNumber("2000-02-29"))).toBe("2000-02-29");
  });

  it("round-trips any day in a wide range", () => {
    fc.assert(
      fc.property(fc.integer({ min: -40_000, max: 80_000 }), (n) => {
        expect(dayNumber(dayFromNumber(n))).toBe(n);
      }),
    );
  });

  it("rejects text that is not a day", () => {
    expect(() => dayNumber("2026-13-01")).toThrow(RangeError);
    expect(() => dayNumber("yesterday")).toThrow(RangeError);
  });
});

describe("makeDayOf", () => {
  const utc = makeDayOf(() => 0, 4);

  it("a session before the rollover hour belongs to the evening before", () => {
    expect(utc("2026-11-13T03:59:00.000Z")).toBe("2026-11-12");
    expect(utc("2026-11-13T04:00:00.000Z")).toBe("2026-11-13");
  });

  it("applies the local offset before the rollover (UTC+3:30)", () => {
    const tehran = makeDayOf(() => 210, 4);
    // 00:30Z is 04:00 local: the new day has just begun
    expect(tehran("2026-11-13T00:30:00.000Z")).toBe("2026-11-13");
    expect(tehran("2026-11-13T00:29:00.000Z")).toBe("2026-11-12");
  });

  it("follows a DST change because the offset is asked per instant", () => {
    // Clocks jump from +60 to +120 at 2026-03-29T01:00Z (Europe-style spring forward).
    const offset = (iso: string) =>
      Date.parse(iso) < Date.parse("2026-03-29T01:00:00Z") ? 60 : 120;
    const dayOf = makeDayOf(offset, 4);
    expect(dayOf("2026-03-29T00:30:00.000Z")).toBe("2026-03-28"); // 01:30 local, before rollover
    expect(dayOf("2026-03-29T01:30:00.000Z")).toBe("2026-03-28"); // 03:30 local, still before 04:00
    expect(dayOf("2026-03-29T02:00:00.000Z")).toBe("2026-03-29"); // 04:00 local
  });

  it("two instants a day apart on the local clock are consecutive days across DST", () => {
    const offset = (iso: string) =>
      Date.parse(iso) < Date.parse("2026-03-29T01:00:00Z") ? 60 : 120;
    const dayOf = makeDayOf(offset, 4);
    const a = dayOf("2026-03-28T20:00:00.000Z"); // 21:00 local
    const b = dayOf("2026-03-29T19:00:00.000Z"); // 21:00 local the next day (23 real hours later)
    expect(dayNumber(b) - dayNumber(a)).toBe(1);
  });
});
