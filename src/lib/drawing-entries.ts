import "server-only";
import { isSchemaError } from "@/lib/schema-check";
import type { createClient } from "@/lib/supabase/server";

/** Someone who came from a convention's booth: their entries in its drawings, and whether their first event has added its 3. Null once the drawings are over. */
export async function myDrawingEntries(supabase: Awaited<ReturnType<typeof createClient>>): Promise<{ token: string; path: string; entries: number; earned: boolean } | null> {
  const { data, error } = await supabase.rpc("my_drawing_entries");
  // Never worth stopping a page for; quiet before the database update.
  if (error && !isSchemaError(error)) console.error("my_drawing_entries failed", error);
  return error ? null : (data ?? null);
}
