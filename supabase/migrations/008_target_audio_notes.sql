alter table targets
  add column if not exists name_audio_url text,
  add column if not exists clue_audio_url text;

insert into storage.buckets (id, name, public)
values
  ('target-audio-notes', 'target-audio-notes', false)
on conflict (id) do nothing;

drop policy if exists "authenticated can access target-audio-notes" on storage.objects;
create policy "authenticated can access target-audio-notes"
on storage.objects
for all
to authenticated
using (bucket_id = 'target-audio-notes')
with check (bucket_id = 'target-audio-notes');
