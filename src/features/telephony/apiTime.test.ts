import { describe, expect, it } from "vitest";
import { listedCall } from "./schemas";

const parse = (started_at: unknown, ended_at: unknown = null) =>
  listedCall.safeParse({ id: "c1", started_at, ended_at });

describe("api4com listed call times", () => {
  it("reads a time labeled Z as São Paulo wall clock", () => {
    const r = parse("2026-12-29T07:44:00.000Z", "2026-12-29T07:46:00.000Z");
    expect(r.data?.started_at.toISOString()).toBe("2026-12-29T10:44:00.000Z");
    expect(r.data?.ended_at?.toISOString()).toBe("2026-12-29T10:46:00.000Z");
  });

  it("reads a time without offset as São Paulo wall clock", () => {
    expect(parse("2026-12-29 07:44:00").data?.started_at.toISOString()).toBe(
      "2026-12-29T10:44:00.000Z",
    );
  });

  it("trusts an explicit offset", () => {
    expect(parse("2026-12-29T07:44:00-03:00").data?.started_at.toISOString()).toBe(
      "2026-12-29T10:44:00.000Z",
    );
  });

  it("rejects what is not a time and keeps a missing end as null", () => {
    expect(parse("soon").success).toBe(false);
    expect(parse("2026-12-29T07:44:00Z", "soon").data?.ended_at).toBeNull();
  });
});
