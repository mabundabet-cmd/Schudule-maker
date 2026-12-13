import type {SupabaseClient} from "@supabase/supabase-js";

export type ActiveStore = {id: string; name: string; company_name: string};

// Returns the first store the signed-in user belongs to, or null.
export async function getActiveStore(db: SupabaseClient): Promise<ActiveStore | null> {
  const {data: {user}} = await db.auth.getUser();
  if (!user) return null;
  const {data} = await db
    .from("store_members")
    .select("store_id, stores(id,name,company_name)")
    .eq("user_id", user.id)
    .limit(1)
    .maybeSingle();
  if (!data) return null;
  const row: any = data;
  const s: any = Array.isArray(row.stores) ? row.stores[0] : row.stores;
  return s ? {id: s.id, name: s.name, company_name: s.company_name} : null;
}
