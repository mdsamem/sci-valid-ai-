# Calibración de SCI·VALID

Compara tu juicio experto con el del sistema en artículos reales, para medir concordancia y ajustar pesos y prompts **con datos**.

## Preparación
1. Copia `cases.example.csv` a `cases.csv` y pon los PDFs en `calibration/papers/`. Esa carpeta está en `.gitignore`: no subas PDFs con derechos de autor al repositorio.
2. Por cada artículo indica:
   - `expert_level`: tu valoración global, `HIGH`, `MODERATE`, `LOW` o `VERY_LOW`. Valora la **certeza de la evidencia** que aporta el artículo, no su interés.
   - `expert_score` (opcional): 0–100 en la misma escala.
   - `notes`: lo esencial de tu juicio (diseño, sesgos, IHQ…).
3. Recomendado: 15–20 artículos, con variedad de diseños y niveles. Mejor si otro patólogo valora también, sin ver tus notas: así se conoce el acuerdo entre expertos, que es el techo razonable.

## Ejecución
```bash
LLM_PROVIDER=openai OPENAI_API_KEY=… CONTACT_EMAIL=… npm run calibrate
```
No necesita base de datos: ejecuta el pipeline completo en memoria con la IA y las fuentes reales.

## Resultado
- `calibration/results.csv`: una fila por artículo con tu nivel, el del sistema, las 8 dimensiones y las alertas críticas.
- `calibration/report.md` con:
  - **kappa ponderado cuadrático**: 0.6–0.8 es sustancial; ≥0.8, casi perfecto;
  - acuerdo exacto y a ±1 nivel;
  - matriz de confusión;
  - error absoluto medio de la puntuación;
  - los desacuerdos de 2 o más niveles, para revisarlos uno por uno.

Cómo usarlo: si el sistema es sistemáticamente más optimista en un diseño, ajusta `DESIGN_CEILING` o `BASE_WEIGHTS` en `src/server/scoring/scoring.ts`, sube `SCORING_VERSION` y vuelve a ejecutar.
