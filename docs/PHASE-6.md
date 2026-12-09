# Fase 6 — Procesamiento de PDF

Todo sin IA: reglas deterministas y auditables. Cada dato indica su procedencia (`From PDF` / `Heuristic`) y, cuando aplica, la página.

## Qué incluye
| Pieza | Archivo | Qué hace |
|---|---|---|
| Lectura | `src/server/pdf/extract.ts` | pdf.js en servidor. Líneas con página, tamaño de letra y posición. Respeta el orden del flujo del PDF, así las maquetas a dos columnas no se mezclan. |
| PaperExtractionService | `src/server/extraction/paper.ts` | **Título**: bloque de letra más grande de la página 1 (si nada destaca, usa las propiedades del PDF; si tampoco, null). **Autores**: línea bajo el título solo si todas las partes parecen nombres. **DOI / PMID**: portada y cuerpo; nunca de la bibliografía. **Año**: línea de cabecera de la página 1. **Resumen y secciones** (Introduction/Background, Methods y variantes, Results, Discussion, Conclusions, Case presentation, References). Deshace guiones de fin de línea. **Revista**: no se deduce del texto; vendrá de Crossref por DOI (Fase 8). |
| StudyDesignService | `src/server/extraction/design.ts` | Puntúa frases indicadoras de 17 diseños, con peso según dónde aparecen (título ×3, resumen ×2, cuerpo ×1). **Excluye la bibliografía.** Precedencias: metaanálisis > revisión sistemática; modelo pronóstico > cohorte. Señal débil ⇒ `UNKNOWN`. Devuelve confianza, alternativa cercana, guías de reporte (CONSORT, STROBE, STARD, TRIPOD, PRISMA, CARE, TREND y REMARK si es un estudio pronóstico de marcadores en Patología) y **las frases del artículo que lo justifican**. |
| Detección de Anatomía Patológica | `src/specialties/pathology/module.ts` | ≥3 términos distintos (IHQ, H&E, WHO classification, TNM, LVI, PNI, márgenes, gemación tumoral, FISH/NGS, Ki-67/PD-L1/HER2/MMR, TMA, patología digital, citología, clon + fabricante…). |
| Pipeline | `src/server/pipeline/runAnalysis.ts` (v0.6.0) | Paso 1 *Reading paper* y paso 2 *Identifying study design* ahora se ejecutan (DONE con un resumen del resultado). El PDF se lee una vez por ejecución. |
| Persistencia | `prisma/schema.prisma` | Metadatos en `papers`; texto completo en `paper_files.extractedText`; `analyses.extractionSummary` y `analyses.designClassification` (JSON); especialidad creada en el catálogo si no existe. |
| Informe | `src/components/report/PaperInfo.tsx` | Tarjetas **Study design** (diseño, confianza, guía de reporte, "Why this design" con la frase resaltada y su página, especialidad detectada con sus términos) y **Extracted from the PDF** (cada campo con su procedencia o "Not found"). |

También: la insignia del análisis distingue **Demo data** (ejemplos) de **No AI model** (artículo real analizado sin IA).

## Migración
Hay dos columnas nuevas en `analyses`:
```bash
npx prisma migrate dev --name phase6_extraction
```

## Cómo probar
1. Sube cualquiera de `tests/fixtures/papers/*.pdf` (artículos **sintéticos**, generados con `npm run fixtures:papers`).
2. La pantalla de progreso mostrará en el paso 2, por ejemplo: "Diagnostic accuracy (high confidence) · Anatomía Patológica."
3. El informe muestra las dos tarjetas nuevas.
4. Prueba con artículos reales tuyos: ahí se verá la precisión real (ver limitaciones).

## Verificado
- 43 pruebas (11 nuevas): título/autores/DOI/PMID/año/resumen/secciones en un artículo a dos columnas; nada inventado cuando falta información; guiones; 5 diseños clasificados con confianza alta y guía correcta; las referencias no cuentan; `UNKNOWN` con señal débil; pipeline completo guardando todo.
- Vista previa: `report-uploaded.html` es el informe producido por el **pipeline real** sobre el artículo sintético de Patología.

## Limitaciones conocidas
- Probado solo con PDFs sintéticos. Los PDFs reales de revistas tienen cabeceras, notas al pie, tablas y figuras que pueden mover el título o los autores; esos campos van marcados como `Heuristic` por eso. Conviene probar con 10–20 artículos reales de Patología y ajustar las reglas.
- Encabezados poco habituales ("Methodology and Data", "Statistical analysis" como sección principal) no se reconocen como sección; su texto queda en la sección anterior. No afecta a la clasificación.
- El diseño por palabras clave falla cuando el artículo usa terminología poco usual. La Fase 7 lo revisará con IA, conservando esta clasificación como segunda opinión trazable.
