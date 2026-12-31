-- Everything the app saves. `kind` says what a record is and `data` holds its fields,
-- checked in code against src/shared/records.ts.
create table records (
  kind text not null,
  id text not null,
  data jsonb,
  -- Milliseconds since 1970 by the phone's clock. The later edit wins.
  updated_at bigint not null,
  deleted boolean not null default false,
  -- Goes up with every accepted write. A phone asks for everything after the last one it saw.
  seq bigint not null,
  primary key (kind, id)
);
create sequence records_seq;
create unique index records_seq_idx on records (seq);

-- The owner's passkeys. Public keys only: a leak of this table lets nobody in.
create table passkeys (
  id text primary key,
  public_key text not null,
  counter bigint not null,
  transports text[] not null default '{}',
  created_at timestamptz not null default now(),
  last_used_at timestamptz
);

-- Signed-in devices. Only a hash of the cookie is kept.
create table sessions (
  token_hash text primary key,
  created_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  expires_at timestamptz not null
);

-- One-time questions a passkey has to answer. Each is deleted the moment it is used.
create table challenges (
  token_hash text primary key,
  challenge text not null,
  purpose text not null check (purpose in ('register', 'login')),
  expires_at timestamptz not null
);

-- Tries at the setup code, so it cannot be guessed.
create table setup_attempts (
  id bigint generated always as identity primary key,
  at timestamptz not null default now()
);
