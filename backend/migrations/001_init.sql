-- Users sign in with Google. Everything else hangs off users and is deleted with them.
CREATE TABLE users (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  google_sub     text NOT NULL UNIQUE,
  email          text NOT NULL,
  name           text,
  picture        text,
  timezone       text NOT NULL DEFAULT 'UTC',
  daily_goal     integer NOT NULL DEFAULT 10 CHECK (daily_goal BETWEEN 5 AND 30),
  strict_tones   boolean NOT NULL DEFAULT false,
  auto_next      boolean NOT NULL DEFAULT true,
  created_at     timestamptz NOT NULL DEFAULT now(),
  last_login_at  timestamptz
);

-- One row per sign-in. The JWT carries the session id (sid); revoking the row ends the session at once.
CREATE TABLE sessions (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id       uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  created_at    timestamptz NOT NULL DEFAULT now(),
  expires_at    timestamptz NOT NULL,
  last_seen_at  timestamptz NOT NULL DEFAULT now(),
  revoked_at    timestamptz,
  user_agent    text,
  ip_hash       text
);
CREATE INDEX sessions_user_idx ON sessions (user_id);

-- Leitner box per user and word. `word` is the hanzi, the deck's stable key.
CREATE TABLE cards (
  user_id   uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  word      text NOT NULL,
  box       integer NOT NULL DEFAULT 0,
  due       date NOT NULL,
  seen      integer NOT NULL DEFAULT 0,
  correct   integer NOT NULL DEFAULT 0,
  last_at   timestamptz,
  PRIMARY KEY (user_id, word)
);
CREATE INDEX cards_due_idx ON cards (user_id, due);

-- A round is one set of daily_goal cards; the first round of a day is n = 1.
CREATE TABLE rounds (
  id          bigserial PRIMARY KEY,
  user_id     uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  day         date NOT NULL,
  n           integer NOT NULL,
  words       text[] NOT NULL,
  created_at  timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, day, n)
);

CREATE TABLE answers (
  id          bigserial PRIMARY KEY,
  user_id     uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  round_id    bigint NOT NULL REFERENCES rounds (id) ON DELETE CASCADE,
  day         date NOT NULL,
  word        text NOT NULL,
  ok          boolean NOT NULL,
  verdict     text NOT NULL,
  heard       text NOT NULL DEFAULT '',
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX answers_user_day_idx ON answers (user_id, day);
CREATE INDEX answers_round_idx ON answers (round_id, word);

-- Security events (sign-ins, sign-outs, failures, deletions). IPs are stored as salted hashes only.
CREATE TABLE audit_log (
  id       bigserial PRIMARY KEY,
  at       timestamptz NOT NULL DEFAULT now(),
  user_id  uuid REFERENCES users (id) ON DELETE SET NULL,
  event    text NOT NULL,
  ip_hash  text,
  detail   jsonb NOT NULL DEFAULT '{}'::jsonb
);
CREATE INDEX audit_log_at_idx ON audit_log (at);
