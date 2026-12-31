-- Solo datos: la API ya no conoce `occupationPlace` ni `occupationSince`. Las campañas
-- distritales que los tenían ya piden las parejas de estudio y trabajo desde 20261228200400.
UPDATE "district_campaigns" SET "fields_to_update" =
  array_remove(array_remove("fields_to_update", 'occupationPlace'), 'occupationSince')
WHERE "fields_to_update" && ARRAY['occupationPlace', 'occupationSince'];
