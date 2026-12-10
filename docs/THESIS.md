# Evaluador de temas de tesis (residentes)

Módulo en español para valorar si un tema de protocolo de tesis es factible, novedoso y relevante.

## Flujo

1. **Captura** (`/thesis/new`): se piden título, pregunta y objetivo (obligatorios). Opcionales: población, diseño, lugar, muestra, tiempo, especialidad y el protocolo completo en PDF o Word (.docx) de hasta 4 MB.
   - El PDF pasa la misma inspección de seguridad que los artículos.
   - Del archivo se guarda solo el texto, nunca el archivo.
2. **Plan (IA):** estructura la pregunta en formato PICO, redacta un resumen y propone de 2 a 4 conceptos de búsqueda en inglés.
3. **Literatura real:** se consulta PubMed para obtener el total de artículos, los de los últimos 5 años, el número de revisiones sistemáticas y hasta 10 referencias numeradas R1…R10.
   - Si PubMed falla, se usa Europe PMC.
   - Si la combinación de conceptos no da resultados, la búsqueda se relaja a los 2 primeros.
4. **Evaluación (IA):** criterios FINER, factibilidad en la residencia, metodología (diseño, variables, sesgos, análisis y tamaño de muestra), pros, contras, alertas, sugerencias y preguntas alternativas.
   - La IA solo puede citar referencias de la lista R#; cualquier otra se descarta.
5. **Veredicto determinista** (`src/server/thesis/scoring.ts`):
   - Pesos FINER: Factible 25 %, Interesante 15 %, Novedoso 20 %, Ético 15 %, Relevante 25 %.
   - Si la puntuación es 75 o más, el veredicto es *Recomendado*. Con 60 a 74 es *Recomendado con ajustes*. Con 45 a 59 es *Replantear*. Por debajo de 45 es *No recomendado*.
   - Un problema ético grave (o un puntaje Ético menor de 40) o una factibilidad menor de 40 bajan el veredicto a *Replantear*.
   - Una alerta grave convierte *Recomendado* en *Con ajustes*.

La evaluación corre en la misma Background Function que los análisis, con trabajos `thesis:<id>`.

## Datos

La tabla `thesis_evaluations` se crea con la migración `netlify/database/migrations/20261210060000_thesis_evaluations.sql`, que también está copiada en `prisma/migrations/`.

## Pruebas

`tests/unit/thesis.test.ts` cubre:
- Lectura de .docx y PDF, y rechazo de un PDF con JavaScript.
- Recuentos, relajación de la búsqueda y uso de Europe PMC como respaldo.
- Reglas del veredicto.
- La ejecución completa con IA simulada.
- Errores sin IA o con la clave rechazada.
- La API: propiedad, validación en español y reintento.
- La función de fondo con trabajos `thesis:`.
