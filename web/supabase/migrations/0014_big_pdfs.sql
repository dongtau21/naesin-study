-- Big PDFs come in parts (each ≤ 50MB, up to 20 parts), so a material's total size may pass 50MB. Safe to re-run.
alter table public.materials drop constraint if exists materials_bytes_check;
alter table public.materials add constraint materials_bytes_check check (bytes > 0 and bytes <= 1048576000);
