# 0018 — Los borradores de campaña se pueden descartar

- **Estado:** Aceptada
- **Fecha:** 2026-12-31
- **Decide:** Habith
- **¿Se aparta del PDF de arquitectura?:** No

## Contexto

El ADR 0007 decidió que no hay `DELETE` para ninguna campaña, porque los datos se conservan siempre. En la práctica, un borrador que ya no sirve se queda en la lista y, si es de una institución, sigue gastando cupo del tope de 20 abiertas.

## Opciones

1. **Dejar todo como está:** nada se pierde, pero los borradores inútiles se acumulan.
2. **Archivar (un estado nuevo):** conserva la fila, pero agrega un estado que habría que tratar en listas, filtros y métricas para algo que nadie llegó a ver.
3. **Borrar solo borradores que nunca se publicaron:** no tienen inscripciones, avisos ni métricas, así que no se pierde historial de nadie.

## Decisión

La opción 3. `DELETE /campaigns/:id` y `DELETE /district-campaigns/:id` eliminan una campaña con estado guardado `DRAFT`, junto con su imagen, y la auditoría registra `CAMPAIGN_DISCARDED`.

Para que "borrador" siga significando "nunca se publicó", la API ya no deja devolver a `DRAFT` una campaña publicada (400 `VALIDATION_FAILED`).

Este ADR solo cambia la regla "No se borran" del ADR 0007. Las campañas publicadas, finalizadas y la del sistema siguen sin poder borrarse.

## Consecuencias

- Las inscripciones siguen sin poder quedar huérfanas: un borrador nunca tuvo estudiantes.
- El descarte no se puede deshacer; la pantalla pide confirmación.
