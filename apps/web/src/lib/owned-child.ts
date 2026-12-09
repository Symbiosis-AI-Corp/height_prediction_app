import type { ChildRow } from "@notch/core";
import { getSupabase } from "@/lib/supabase";

export async function getOwnedChild(userId: string, id: string): Promise<ChildRow | null> {
  const { data, error } = await getSupabase()
    .from("Child")
    .select("*")
    .eq("id", id)
    .eq("userId", userId)
    .is("deletedAt", null)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data as ChildRow | null;
}
