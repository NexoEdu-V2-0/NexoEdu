-- Solo datos: las campañas distritales que ya pedían lugar o fecha de ocupación
-- piden también los campos separados de estudio y trabajo.
UPDATE "district_campaigns" SET "fields_to_update" = "fields_to_update" || ARRAY(
  SELECT field FROM unnest(ARRAY['studyPlace', 'studySince', 'workPlace', 'workSince']) AS field
  WHERE field <> ALL ("district_campaigns"."fields_to_update")
)
WHERE "fields_to_update" && ARRAY['occupationPlace', 'occupationSince'];
