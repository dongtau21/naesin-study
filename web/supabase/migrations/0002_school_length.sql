-- School names: 1–40 characters (matches the input's maxLength).
alter table public.profiles
  add constraint profiles_school_length check (school is null or char_length(school) between 1 and 40);
