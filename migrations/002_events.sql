CREATE TABLE events (
  id text PRIMARY KEY,
  organizer_id text NOT NULL REFERENCES users (id),
  name text NOT NULL,
  starts_at timestamptz NOT NULL,
  venue text NOT NULL,
  capacity integer NOT NULL CHECK (capacity >= 1),
  price_cents integer NOT NULL CHECK (price_cents > 0),
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published', 'cancelled')),
  occupied integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  -- R03 e R07: nem a compra nem a edição conseguem deixar mais vagas ocupadas do que lotação.
  CONSTRAINT events_occupied_within_capacity CHECK (occupied BETWEEN 0 AND capacity)
);

CREATE INDEX events_organizer ON events (organizer_id);
