CREATE TABLE tickets (
  id text PRIMARY KEY,
  event_id text NOT NULL REFERENCES events (id),
  code text NOT NULL CONSTRAINT tickets_code_unique UNIQUE,
  -- Vazio nas compras pela API de parceiros.
  user_id text REFERENCES users (id),
  buyer_email text NOT NULL,
  price_cents integer NOT NULL CHECK (price_cents > 0),
  status text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'confirmed', 'declined', 'cancelled', 'refunded')),
  checked_in_at timestamptz
    CHECK (checked_in_at IS NULL OR status IN ('confirmed', 'refunded')),
  -- Identifica o envio do formulário, para que a repetição não crie outro ingresso.
  request_id text,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, event_id, request_id)
);

CREATE INDEX tickets_event ON tickets (event_id);

CREATE TABLE charges (
  ticket_id text PRIMARY KEY REFERENCES tickets (id),
  outcome text NOT NULL CHECK (outcome IN ('confirmed', 'declined')),
  respond_at timestamptz NOT NULL,
  delivered_at timestamptz
);

CREATE INDEX charges_waiting ON charges (respond_at) WHERE delivered_at IS NULL;

-- R05: vagas ocupadas são os ingressos pendentes mais os confirmados. A constraint
-- events_occupied_within_capacity recusa o comando que passar da lotação (R07).
CREATE FUNCTION count_inserted_tickets() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  UPDATE events e SET occupied = e.occupied + d.delta
    FROM (SELECT event_id, count(*) AS delta FROM new_rows
           WHERE status IN ('pending', 'confirmed') GROUP BY event_id) d
   WHERE e.id = d.event_id;
  RETURN NULL;
END $$;

CREATE TRIGGER tickets_inserted AFTER INSERT ON tickets
  REFERENCING NEW TABLE AS new_rows
  FOR EACH STATEMENT EXECUTE FUNCTION count_inserted_tickets();

CREATE FUNCTION count_updated_tickets() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  UPDATE events e SET occupied = e.occupied + d.delta
    FROM (SELECT event_id, sum(delta) AS delta
            FROM (SELECT event_id, 1 AS delta FROM new_rows WHERE status IN ('pending', 'confirmed')
                  UNION ALL
                  SELECT event_id, -1 FROM old_rows WHERE status IN ('pending', 'confirmed')) moves
           GROUP BY event_id) d
   WHERE e.id = d.event_id AND d.delta <> 0;
  RETURN NULL;
END $$;

CREATE TRIGGER tickets_updated AFTER UPDATE ON tickets
  REFERENCING OLD TABLE AS old_rows NEW TABLE AS new_rows
  FOR EACH STATEMENT EXECUTE FUNCTION count_updated_tickets();

-- Transições válidas do ingresso, e o que nunca muda depois da compra.
CREATE FUNCTION guard_ticket_update() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.status <> OLD.status
     AND NOT (OLD.status = 'pending' AND NEW.status IN ('confirmed', 'declined', 'cancelled'))
     AND NOT (OLD.status = 'confirmed' AND NEW.status = 'refunded') THEN
    RAISE EXCEPTION 'transição de ingresso inválida: % para %', OLD.status, NEW.status;
  END IF;
  IF (NEW.event_id, NEW.code, NEW.price_cents) IS DISTINCT FROM
     (OLD.event_id, OLD.code, OLD.price_cents) THEN
    RAISE EXCEPTION 'evento, código e preço do ingresso não mudam depois da compra';
  END IF;
  RETURN NEW;
END $$;

CREATE TRIGGER tickets_guard BEFORE UPDATE ON tickets
  FOR EACH ROW EXECUTE FUNCTION guard_ticket_update();
