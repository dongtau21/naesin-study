-- prefs must be a small JSON object (settings only, not a storage bucket).
alter table public.profiles
  add constraint profiles_prefs_shape check (jsonb_typeof(prefs) = 'object' and pg_column_size(prefs) < 1024);
