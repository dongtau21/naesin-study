import type { SupabaseClient } from "@supabase/supabase-js";

type Me = { supabase: SupabaseClient; userId: string };

export type Person = { id: string; name: string | null; email: string; school: string | null; grade: number | null; status: "pending" | "approved" | "paused"; created_at: string };
export type PersonStatus = Person["status"];

/** Am I the one who approves friends? (false until migration 0011 has run) */
export async function amAdmin(me: Me): Promise<boolean> {
  const { data, error } = await me.supabase.rpc("am_admin");
  return !error && data === true;
}

/** Everyone else, the waiting ones first. Empty for non-admins (the database checks). */
export async function listPeople(me: Me): Promise<Person[]> {
  const { data } = await me.supabase.rpc("list_people");
  return (data as Person[] | null) ?? [];
}

export async function setPersonStatus(me: Me, id: string, status: PersonStatus): Promise<boolean> {
  const { data, error } = await me.supabase.rpc("set_person_status", { target: id, new_status: status });
  return !error && data === true;
}
