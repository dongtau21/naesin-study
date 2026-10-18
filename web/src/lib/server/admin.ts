import type { SupabaseClient } from "@supabase/supabase-js";

type Me = { supabase: SupabaseClient; userId: string };

export type Activity = {
  id: string;
  name: string;
  status: string;
  joined_at: string;
  has_key: boolean;
  key_shared: boolean;
  materials: number;
  answers_7d: number;
  minutes_7d: number;
  correct_7d: number;
  last_study: string | null;
};
export type MaterialRow = {
  id: string;
  title: string;
  owner_name: string;
  kind: string;
  subject: string | null;
  status: string;
  progress: number;
  total: number;
  concepts: number;
  questions: number;
  created_at: string;
};

/** Each friend's last 7 days (admins only; null until migration 0016 has run). */
export async function getActivity(me: Me): Promise<Activity[] | null> {
  const { data, error } = await me.supabase.rpc("admin_activity");
  return error ? null : ((data as Activity[] | null) ?? []);
}

/** Every material, newest first (admins only; null until migration 0016 has run). */
export async function getAllMaterials(me: Me): Promise<MaterialRow[] | null> {
  const { data, error } = await me.supabase.rpc("admin_materials");
  return error ? null : ((data as MaterialRow[] | null) ?? []);
}
