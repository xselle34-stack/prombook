import { describe, it, expect } from "vitest";
import {
  validatePhoto,
  isActiveStory,
  syntheticEmail,
  winningCandidateIds,
} from "@/lib/prombook";
describe("PromBook photo and story rules", () => {
  it("uses a valid domain for generated sign-in emails", () => {
    expect(syntheticEmail("Selle X", "Form 1")).toBe(
      "selle.xform.1@prombook.online",
    );
  });

  describe("prom voting results", () => {
    it("returns all tied leaders and no winner when every candidate has zero votes", () => {
      const candidates = [
        { id: "queen-1" },
        { id: "queen-2" },
        { id: "queen-3" },
      ];
      expect(
        winningCandidateIds(candidates, { "queen-1": 4, "queen-2": 1 }),
      ).toEqual(["queen-1"]);
      expect(
        winningCandidateIds(candidates, { "queen-1": 4, "queen-2": 4 }),
      ).toEqual(["queen-1", "queen-2"]);
      expect(winningCandidateIds(candidates, {})).toEqual([]);
    });
  });

  it("accepts a 10 MB JPEG but rejects larger uploads", () => {
    expect(
      validatePhoto({ type: "image/jpeg", size: 10 * 1024 * 1024 }),
    ).toBeNull();
    expect(
      validatePhoto({ type: "image/jpeg", size: 10 * 1024 * 1024 + 1 }),
    ).not.toBeNull();
  });
  it("rejects executable and unsupported uploads", () => {
    expect(
      validatePhoto({ type: "application/javascript", size: 100 }),
    ).not.toBeNull();
  });
  it("expires stories after 24 hours", () => {
    const now = Date.parse("2026-12-08T12:00:00Z");
    expect(isActiveStory("2026-12-07T12:00:01Z", now)).toBe(true);
    expect(isActiveStory("2026-12-07T12:00:00Z", now)).toBe(false);
  });
});
