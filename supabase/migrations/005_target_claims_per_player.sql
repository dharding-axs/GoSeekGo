alter table target_claims
drop constraint if exists target_claims_hunt_id_target_id_key;

alter table target_claims
add constraint target_claims_hunt_id_target_id_player_id_key
unique (hunt_id, target_id, player_id);
