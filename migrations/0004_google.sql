-- Two people may have a record with the same kind and id, such as a weigh-in on one day.
-- The code that needed the old key is gone since the last release.
alter table records drop constraint records_pkey;
alter table records add constraint records_pkey primary key using index records_person_kind_id_idx;

-- Signing in with Google asks a one-time question too, and has more to remember until the
-- answer comes: what it has to match, and whose phone asked.
alter table challenges drop constraint challenges_purpose_check;
alter table challenges add constraint challenges_purpose_check check (purpose in ('register', 'login', 'google'));
alter table challenges add column details jsonb not null default '{}';
