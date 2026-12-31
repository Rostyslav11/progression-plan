-- The report behind a link, one at a time. Only a hash of the link is kept. The row is
-- deleted with the last open, when it is cancelled, and once its time is over.
create table reports (
  token_hash text primary key,
  body text not null,
  opens_left int not null,
  expires_at timestamptz not null
);
