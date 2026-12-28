// Owner-run only. Default invocation is an offline dry-run; it reads no credentials.
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { pathToFileURL } from "node:url";
import { isTrustedServerCredential } from "./import-song";

export function winterRemovalPlan(song: { id: string; slug: string; learning_mapping: unknown }) {
  if (!song.id || song.slug !== "winter") throw new Error("Expected exactly the winter song.");
  const mapping = song.learning_mapping;
  if (!mapping || typeof mapping !== "object" || Array.isArray(mapping)) throw new Error("Winter mapping is not an object; no change made.");
  const before = mapping as Record<string, unknown>;
  const value = before.karaokeManifestUrl;
  if (value != null && typeof value !== "string") throw new Error("Unexpected manifest value; no change made.");
  const after = { ...before };
  delete after.karaokeManifestUrl;
  return { id: song.id, before, after, manifestBefore: value ?? null, changed: Object.hasOwn(before, "karaokeManifestUrl") };
}

export async function removeWinterKaraoke(client: SupabaseClient) {
  const { data: song, error } = await client.from("songs").select("id,slug,learning_mapping").eq("slug", "winter").single();
  if (error || !song) throw new Error("Could not read exactly one winter song; no change made.");
  const plan = winterRemovalPlan(song);
  console.log(JSON.stringify({ slug: "winter", before: plan.manifestBefore, plannedAfter: null }));
  if (!plan.changed) return { before: plan.manifestBefore, after: null, changed: false };
  // Compare the entire original JSONB value, so concurrent mapping edits are never lost.
  const { data: updated, error: updateError } = await client.from("songs")
    .update({ learning_mapping: plan.after }).eq("id", plan.id).eq("slug", "winter")
    .filter("learning_mapping", "eq", JSON.stringify(plan.before))
    .select("id,slug,learning_mapping");
  if (updateError || updated?.length !== 1) throw new Error("Removal failed or mapping changed concurrently. Re-read before retrying.");
  const verified = winterRemovalPlan(updated[0]);
  if (verified.changed) throw new Error("Returned mapping still has a manifest reference; inspect before retrying.");
  return { before: plan.manifestBefore, after: null, changed: true };
}

async function main() {
  const args = process.argv.slice(2);
  if (args.some((arg) => !["--apply", "--dry-run"].includes(arg)) || (args.includes("--apply") && args.includes("--dry-run"))) throw new Error("Use --dry-run or the owner-confirmed launcher.");
  if (!args.includes("--apply")) {
    console.log(JSON.stringify({ dryRun: true, slug: "winter", change: "Remove only learning_mapping.karaokeManifestUrl", before: "Read after owner confirmation", after: null, storageChanges: 0, otherSongFieldsChanged: 0 }, null, 2));
    return;
  }
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !isTrustedServerCredential(key)) throw new Error("Owner-managed Supabase URL and server credential required.");
  const client = createClient(url, key!, { auth: { persistSession: false, autoRefreshToken: false } });
  console.log(JSON.stringify(await removeWinterKaraoke(client)));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error: unknown) => { console.error(error instanceof Error ? error.message : "Removal failed."); process.exitCode = 1; });
}
