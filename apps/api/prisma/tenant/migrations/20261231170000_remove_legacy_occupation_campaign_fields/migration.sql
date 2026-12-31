DO $migration$ BEGIN
  -- Solo datos: la API ya no conoce `occupationPlace` ni `occupationSince`. Las campañas
  -- que los tenían ya piden las parejas de estudio y trabajo desde 20261228200344.
  UPDATE "campaigns" SET "fields_to_update" =
    array_remove(array_remove("fields_to_update", 'occupationPlace'), 'occupationSince')
  WHERE "fields_to_update" && ARRAY['occupationPlace', 'occupationSince'];
END $migration$;
