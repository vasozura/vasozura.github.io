import { describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { removeWinterKaraoke, winterRemovalPlan } from "./remove-winter-karaoke";

const song = { id: "winter-id", slug: "winter", learning_mapping: { karaokeManifestUrl: "https://example.test/winter/manifest.json", piano: { part: 2 }, source_sha256: "keep" } };
function fixture(conflict = false, row = song) {
  const calls: Array<[string, ...unknown[]]> = [];
  let updating = false;
  const query = {
    select: vi.fn((...args: unknown[]) => {
      calls.push(["select", ...args]);
      return updating ? Promise.resolve({ data: conflict ? [] : [{ ...row, learning_mapping: winterRemovalPlan(row).after }], error: null }) : query;
    }),
    eq: vi.fn((...args: unknown[]) => { calls.push(["eq", ...args]); return query; }),
    filter: vi.fn((...args: unknown[]) => { calls.push(["filter", ...args]); return query; }),
    single: vi.fn(async () => ({ data: row, error: null })),
    update: vi.fn((...args: unknown[]) => { updating = true; calls.push(["update", ...args]); return query; }),
  };
  const client = { from: vi.fn((table: string) => { calls.push(["from", table]); return query; }) } as unknown as SupabaseClient;
  return { client, calls, query };
}

describe("owner-run Winter karaoke removal", () => {
  it("preserves nested metadata and the original input", () => {
    const plan = winterRemovalPlan(song);
    expect(plan.after).toEqual({ piano: { part: 2 }, source_sha256: "keep" });
    expect(song.learning_mapping.karaokeManifestUrl).toContain("manifest.json");
  });
  it("refuses other songs and malformed mappings", () => {
    expect(() => winterRemovalPlan({ ...song, slug: "other" })).toThrow();
    for (const value of [null, [], "bad", { karaokeManifestUrl: 4 }]) expect(() => winterRemovalPlan({ ...song, learning_mapping: value })).toThrow();
  });
  it("updates only mapping with id, slug and original JSONB equality guards", async () => {
    const f = fixture();
    expect(await removeWinterKaraoke(f.client)).toEqual({ before: song.learning_mapping.karaokeManifestUrl, after: null, changed: true });
    expect(f.query.update).toHaveBeenCalledExactlyOnceWith({ learning_mapping: { piano: { part: 2 }, source_sha256: "keep" } });
    expect(f.calls).toContainEqual(["eq", "id", "winter-id"]);
    expect(f.calls).toContainEqual(["eq", "slug", "winter"]);
    expect(f.calls).toContainEqual(["filter", "learning_mapping", "eq", JSON.stringify(song.learning_mapping)]);
    expect(f.calls.filter(([name]) => name === "from")).toEqual([["from", "songs"], ["from", "songs"]]);
  });
  it("fails closed on concurrent changes instead of retrying stale metadata", async () => {
    const f = fixture(true);
    await expect(removeWinterKaraoke(f.client)).rejects.toThrow("concurrently");
    expect(f.query.update).toHaveBeenCalledTimes(1);
  });
  it("does not write when already removed", async () => {
    const f = fixture(false, { ...song, learning_mapping: winterRemovalPlan(song).after } as typeof song);
    expect(await removeWinterKaraoke(f.client)).toEqual({ before: null, after: null, changed: false });
    expect(f.query.update).not.toHaveBeenCalled();
  });
});
