insert into storage.buckets (id, name, public)
values
  ('target-reference-images', 'target-reference-images', false),
  ('player-submissions', 'player-submissions', false)
on conflict (id) do nothing;
