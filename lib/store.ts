import type {SupabaseClient} from "@supabase/supabase-js";

export type ActiveStore = {id: string; name: string; company_name: string};

// All stores the signed-in user belongs to, oldest first.
export async function listStores(db: SupabaseClient): Promise<ActiveStore[]> {
  const {data: {user}} = await db.auth.getUser();
  if (!user) return [];
  const {data} = await db
    .from("store_members")
    .select("created_at, stores(id,name,company_name)")
    .eq("user_id", user.id)
    .order("created_at");
  const out: ActiveStore[] = [];
  for (const row of (data || []) as any[]) {
    const s: any = Array.isArray(row.stores) ? row.stores[0] : row.stores;
    if (s) out.push({id: s.id, name: s.name, company_name: s.company_name});
  }
  return out;
}

// The preferred store if the user belongs to it, otherwise their first store.
export async function getActiveStore(db: SupabaseClient, preferredId?: string | null): Promise<ActiveStore | null> {
  const all = await listStores(db);
  if (!all.length) return null;
  return all.find(s => s.id === preferredId) || all[0];
}
