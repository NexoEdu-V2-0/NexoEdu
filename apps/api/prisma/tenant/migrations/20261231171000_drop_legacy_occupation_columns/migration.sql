DO $migration$ BEGIN
  -- Antes de borrar, rescatamos lo que la copia de 20261228200344 no alcanzó a ver: entre
  -- esa migración y el despliegue de la API nueva, la vieja seguía escribiendo aquí.
  -- Solo se copia a quien no tiene nada en las columnas nuevas ni historial de ellas; si hay
  -- historial, la persona ya las cambió (o las vació) y no se le devuelve un dato viejo.
  UPDATE "students" SET
    "study_place" = CASE WHEN "occupation_status" IN ('STUDYING', 'BOTH') THEN "occupation_place" END,
    "study_since" = CASE WHEN "occupation_status" IN ('STUDYING', 'BOTH') THEN "occupation_since" END,
    "work_place" = CASE WHEN "occupation_status" IN ('WORKING', 'BOTH') THEN "occupation_place" END,
    "work_since" = CASE WHEN "occupation_status" IN ('WORKING', 'BOTH') THEN "occupation_since" END
  WHERE "occupation_status" IN ('STUDYING', 'WORKING', 'BOTH')
    AND ("occupation_place" IS NOT NULL OR "occupation_since" IS NOT NULL)
    AND "study_place" IS NULL AND "study_since" IS NULL
    AND "work_place" IS NULL AND "work_since" IS NULL
    AND NOT EXISTS (
      SELECT 1 FROM "data_change_history" AS history
      WHERE history."student_id" = "students"."id"
        AND history."field" IN ('studyPlace', 'studySince', 'workPlace', 'workSince')
    );

  -- AlterTable
  ALTER TABLE "students" DROP COLUMN "occupation_place",
  DROP COLUMN "occupation_since";
END $migration$;
