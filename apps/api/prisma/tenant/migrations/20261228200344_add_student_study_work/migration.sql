DO $migration$ BEGIN
  -- AlterTable
  ALTER TABLE "students" ADD COLUMN     "study_place" TEXT,
  ADD COLUMN     "study_since" DATE,
  ADD COLUMN     "work_place" TEXT,
  ADD COLUMN     "work_since" DATE;

  -- Lo que ya estaba guardado pasa a la pareja que corresponde. Con BOTH no se sabe
  -- si el dato era del estudio o del trabajo, así que queda en las dos. Las columnas
  -- viejas no se tocan: se borran en otro PR (expand-contract).
  UPDATE "students" SET
    "study_place" = CASE WHEN "occupation_status" IN ('STUDYING', 'BOTH') THEN "occupation_place" END,
    "study_since" = CASE WHEN "occupation_status" IN ('STUDYING', 'BOTH') THEN "occupation_since" END,
    "work_place" = CASE WHEN "occupation_status" IN ('WORKING', 'BOTH') THEN "occupation_place" END,
    "work_since" = CASE WHEN "occupation_status" IN ('WORKING', 'BOTH') THEN "occupation_since" END
  WHERE "occupation_status" IN ('STUDYING', 'WORKING', 'BOTH');

  -- Las campañas que ya pedían lugar o fecha piden también los campos nuevos.
  UPDATE "campaigns" SET "fields_to_update" = "fields_to_update" || ARRAY(
    SELECT field FROM unnest(ARRAY['studyPlace', 'studySince', 'workPlace', 'workSince']) AS field
    WHERE field <> ALL ("campaigns"."fields_to_update")
  )
  WHERE "fields_to_update" && ARRAY['occupationPlace', 'occupationSince'];
END $migration$;
