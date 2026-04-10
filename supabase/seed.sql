insert into hunts (id, code, name, status, mode)
values
  ('11111111-1111-1111-1111-111111111111', 'PARTY1', 'Living Room Loot', 'draft', 'solo')
on conflict (id) do nothing;

insert into targets (hunt_id, name, description, clue, points, zone, is_active)
values
  ('11111111-1111-1111-1111-111111111111', 'Disco Duck', 'Small yellow rubber duck with shiny sunglasses.', 'Find the party animal near the place everyone sits.', 20, 'living room', true),
  ('11111111-1111-1111-1111-111111111111', 'Neon Sock', 'Bright neon sock hidden near shoes or bags.', 'Look where people leave for adventures.', 15, 'entryway', true),
  ('11111111-1111-1111-1111-111111111111', 'Golden Cup', 'Metallic-looking cup or trophy-like object.', 'A shiny prize is waiting to be spotted.', 25, 'kitchen', true)
on conflict do nothing;
