-- R10: o ingresso entra uma vez só. Depois de preenchido, o check-in não muda nem se apaga.
CREATE FUNCTION guard_ticket_checkin() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'check-in já registrado não muda';
END $$;

CREATE TRIGGER tickets_checkin_guard BEFORE UPDATE ON tickets
  FOR EACH ROW
  WHEN (OLD.checked_in_at IS NOT NULL AND NEW.checked_in_at IS DISTINCT FROM OLD.checked_in_at)
  EXECUTE FUNCTION guard_ticket_checkin();
