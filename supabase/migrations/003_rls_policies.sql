alter table hunts enable row level security;
alter table targets enable row level security;
alter table players enable row level security;
alter table submissions enable row level security;
alter table scores enable row level security;
alter table target_claims enable row level security;
alter table activity_events enable row level security;

drop policy if exists "allow all hunts for authenticated users" on hunts;
create policy "allow all hunts for authenticated users"
on hunts
for all
to authenticated
using (true)
with check (true);

drop policy if exists "allow all targets for authenticated users" on targets;
create policy "allow all targets for authenticated users"
on targets
for all
to authenticated
using (true)
with check (true);

drop policy if exists "allow all players for authenticated users" on players;
create policy "allow all players for authenticated users"
on players
for all
to authenticated
using (true)
with check (true);

drop policy if exists "allow all submissions for authenticated users" on submissions;
create policy "allow all submissions for authenticated users"
on submissions
for all
to authenticated
using (true)
with check (true);

drop policy if exists "allow all scores for authenticated users" on scores;
create policy "allow all scores for authenticated users"
on scores
for all
to authenticated
using (true)
with check (true);

drop policy if exists "allow all target_claims for authenticated users" on target_claims;
create policy "allow all target_claims for authenticated users"
on target_claims
for all
to authenticated
using (true)
with check (true);

drop policy if exists "allow all activity_events for authenticated users" on activity_events;
create policy "allow all activity_events for authenticated users"
on activity_events
for all
to authenticated
using (true)
with check (true);

drop policy if exists "authenticated can access target-reference-images" on storage.objects;
create policy "authenticated can access target-reference-images"
on storage.objects
for all
to authenticated
using (bucket_id = 'target-reference-images')
with check (bucket_id = 'target-reference-images');

drop policy if exists "authenticated can access player-submissions" on storage.objects;
create policy "authenticated can access player-submissions"
on storage.objects
for all
to authenticated
using (bucket_id = 'player-submissions')
with check (bucket_id = 'player-submissions');
