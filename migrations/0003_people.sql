-- Everybody who has a profile. Everything saved before there were profiles belongs to
-- 'owner', whose row is made here.
create table people (
  id text primary key,
  -- The address they sign in with at Google, in small letters. Empty until they do.
  email text unique,
  -- Google's own number for the account, which stays when its address changes.
  google_id text unique,
  created_at timestamptz not null default now()
);
insert into people (id) values ('owner');

-- The default is for the version of the app that is still running while this one starts.
alter table records add column person text not null default 'owner' references people (id);
alter table passkeys add column person text not null default 'owner' references people (id);
alter table sessions add column person text not null default 'owner' references people (id);
alter table reports add column person text not null default 'owner' references people (id);

-- Two people can weigh in on the same day. The old primary key (kind, id) still forbids
-- that: the running version needs it, so it goes in the next migration.
create unique index records_person_kind_id_idx on records (person, kind, id);
create index records_person_seq_idx on records (person, seq);
