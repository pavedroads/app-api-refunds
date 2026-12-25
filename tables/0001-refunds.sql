-- What we know of a payment, from the first time that somebody wants money back from it.
-- One row for each, so that everybody who asks at the same moment waits here for the one before.
create table payments (
  payment    text primary key,
  paid       integer not null,
  given_back integer not null default 0,
  constraint never_more_than_paid check (given_back between 0 and paid)
);

create table refunds (
  refund   text primary key,
  payment  text not null references payments,
  business text not null,
  amount   integer not null check (amount > 0),
  currency text not null,
  reason   text not null,
  state    text not null default 'asked' check (state in ('asked', 'sent', 'done', 'failed')),
  message  text,                                   -- for a person: why it failed
  at       timestamptz not null default now(),
  ended    timestamptz                             -- when the card processor told us how it went
);
create index refunds_of_a_business on refunds (business, at desc, refund desc);
