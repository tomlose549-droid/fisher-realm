-- Additive follow-up after production 003: cover audit foreign-key lookups.
begin;
create index bans_actor_idx on fr_private.bans(actor);
create index bans_target_idx on fr_private.bans(target);
create index bans_revoked_by_idx on fr_private.bans(revoked_by);
commit;
