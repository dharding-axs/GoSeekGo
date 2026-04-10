alter table hunts
add column if not exists timer_limit_seconds integer check (timer_limit_seconds is null or timer_limit_seconds > 0);
