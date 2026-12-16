-- La auditoría es de solo-agregar (Ley 1581). Los permisos de roles.sql ya le
-- quitan UPDATE, DELETE y TRUNCATE al rol de la API; este trigger cubre además
-- al dueño de la tabla, que es quien corre las migraciones.
CREATE FUNCTION public.audit_logs_block_changes() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'audit_logs solo admite INSERT: la auditoría no se edita ni se borra';
END;
$$;

CREATE TRIGGER audit_logs_no_update_delete
  BEFORE UPDATE OR DELETE ON public.audit_logs
  FOR EACH ROW EXECUTE FUNCTION public.audit_logs_block_changes();

CREATE TRIGGER audit_logs_no_truncate
  BEFORE TRUNCATE ON public.audit_logs
  FOR EACH STATEMENT EXECUTE FUNCTION public.audit_logs_block_changes();
