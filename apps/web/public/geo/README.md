# Barrios de Barranquilla

`barranquilla-barrios.geojson` son los límites de los barrios que usa el mapa del tablero distrital (HU-56).

- **Fuente:** [Barrios de Barranquilla según POT](https://www.datos.gov.co/d/qui6-qeux), Alcaldía Distrital de Barranquilla, en Datos Abiertos Colombia. Descargado el 22 de diciembre de 2026.
- **Licencia:** [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/deed.es). Hay que citar la fuente (el mapa la muestra en su atribución) y este archivo, que es una versión modificada, se comparte con la misma licencia.
- **Cambios hechos:** coordenadas redondeadas a 5 decimales (cerca de 1 metro), solo se conservan el nombre y se agregó `code`. Los límites no se simplificaron: así pesa menos de 500 KB.

## Correspondencia con el catálogo

`code` es el de `neighborhoods.code`. Se comparó el nombre sin tildes ni mayúsculas, y coincidieron 153. Otros 14 son el mismo barrio escrito distinto:

| `neighborhoods.code` | Nombre en la fuente |
|---|---|
| `abajo` | Barrio Abajo |
| `altos-del-prado` | Alto Prado |
| `bellarena` | Bella Arena |
| `bethania` | Betania |
| `corregimiento-de-juan-mina` | Corregimiento Juan Mina |
| `corregimiento-eduardo-santos-la-playa` | Corregimiento La Playa |
| `el-limon` | Limón |
| `la-arboraya` | La Alboraya |
| `las-tres-ave-maria` | Las Tres Ave Marías |
| `primero-de-mayo-el-ferry` | Primero de Mayo |
| `santo-domingo` | Santodomingo |
| `siete-de-abril` | 7 de Abril |
| `siete-de-agosto` | 7 de Agosto |
| `veinte-de-julio` | 20 de Julio |

Quedan 20 barrios del catálogo sin polígono: no se adivinó cuál era. Salen en la vista de tabla y en el selector, pero no en el mapa. Los 22 polígonos sin barrio en el catálogo llevan `code: null`.
