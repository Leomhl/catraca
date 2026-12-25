-- R11: o cancelamento não tem volta. No evento cancelado só muda occupied, que os ingressos
-- atualizam ao serem estornados ou cancelados.
CREATE FUNCTION guard_event_update() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.status = 'cancelled'
     AND to_jsonb(NEW) - 'occupied' IS DISTINCT FROM to_jsonb(OLD) - 'occupied' THEN
    RAISE EXCEPTION 'evento cancelado não muda';
  END IF;
  IF (OLD.status = 'draft' AND NEW.status = 'cancelled')
     OR (OLD.status = 'published' AND NEW.status = 'draft') THEN
    RAISE EXCEPTION 'transição de evento inválida: % para %', OLD.status, NEW.status;
  END IF;
  RETURN NEW;
END $$;

CREATE TRIGGER events_guard BEFORE UPDATE ON events
  FOR EACH ROW EXECUTE FUNCTION guard_event_update();
