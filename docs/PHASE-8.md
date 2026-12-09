# Fase 8 — Literatura científica

Fuentes públicas y gratuitas, sin claves obligatorias. Endpoints tomados de la documentación oficial de cada servicio (referencias en `src/server/literature/types.ts`).

| Fuente | Para qué | Endpoint |
|---|---|---|
| **Crossref** | Metadatos autoritativos por DOI: revista, año, autores, título | `GET https://api.crossref.org/works/{doi}?mailto=…` (polite pool) |
| **PubMed** (NCBI E-utilities) | PMID a partir del DOI; revisiones sistemáticas del tema | `esearch.fcgi` + `esummary.fcgi`, `retmode=json`, `tool`, `email`, `api_key` |
| **Europe PMC** | Artículos relacionados **con resumen** y PDF de acceso abierto | `GET https://www.ebi.ac.uk/europepmc/webservices/rest/search?format=json&resultType=core` |
| **ClinicalTrials.gov** v2 | Registro del ensayo cuando el artículo cita un NCT | `GET https://clinicaltrials.gov/api/v2/studies/{nctId}` |

## Qué hace
1. **Reading paper**: si el PDF tiene DOI (o PMID), se confirma en Crossref (y PubMed). Título, autores, revista y año pasan a ser los oficiales, marcados *External source*. La tarjeta "Extracted from the PDF" lo indica ("metadata verified with Crossref and PubMed").
2. **Assessing relevance**:
   - Búsqueda con los términos clave del título: revisiones sistemáticas en PubMed + artículos en Europe PMC. Se unen sin duplicados, **se excluye el propio artículo** y se prefiere el registro que trae resumen.
   - Si el artículo cita un **NCT**, se recupera su registro de ClinicalTrials.gov.
   - **Con IA**: el modelo recibe esos registros etiquetados [R1], [R2]… y solo puede citarlos por su etiqueta. Devuelve la **consistencia con la evidencia** (0–100) y la relación de cada registro (*Supports / Contradicts / Related*). Los que juzga no relevantes no se guardan.
   - **Sin IA**: los registros se guardan como *Related* y la consistencia queda sin evaluar.
3. **Related evidence** en la pestaña Global Relevance: cada registro con su fuente, PMID/DOI y enlace.
4. **New Analysis → DOI / PMID / URL**: busca el artículo y muestra metadatos y resumen. Si Europe PMC informa un **PDF de acceso abierto**, ofrece el enlace para descargarlo y subirlo. Con un enlace se lee el DOI/PMID del propio link (doi.org, PubMed, Europe PMC o la web de la revista); **el servidor no descarga páginas arbitrarias**, para evitar SSRF.

## Garantías
- Solo se citan registros **recuperados** de una fuente, con identificador y enlace. El modelo no puede añadir referencias.
- Caché de 7 días en `literature_cache`: menos llamadas y constancia de lo recuperado.
- Ritmo por fuente según sus límites: Crossref 10/s, PubMed 3/s (10/s con clave), Europe PMC y ClinicalTrials.gov conservador. Reintentos en 429/5xx.
- Si una fuente falla, **el análisis termina igual** y el paso dice cuál no respondió.

## Configuración
```bash
CONTACT_EMAIL="tu@correo"     # recomendado: Crossref y NCBI lo usan para contactarte si hay problemas
NCBI_API_KEY=""               # opcional (cuenta NCBI): 10 peticiones/s
LITERATURE_ENABLED="true"     # "false" para desactivar (p. ej. sin internet)
```
Migración (columna `references.note`):
```bash
npx prisma migrate dev --name phase8_literature
```

## Verificado aquí
- 69 pruebas (14 nuevas): construcción exacta de URLs (mailto, tool/email, `systematic[sb]`, `retmode=json`) y lectura de las cuatro APIs con respuestas de forma documentada. La forma de Crossref se contrastó con una respuesta real. También: 404 → null, caché, ritmo y reintento, términos de búsqueda, unión/deduplicado/exclusión del propio artículo, fallo parcial de fuentes, identificadores y enlaces, pipeline sin IA y con IA (consistencia, relaciones, descarte de no relevantes), API `/api/lookup`.

## No verificado aquí
- **Llamadas reales** a las cuatro APIs (el entorno no tiene salida a internet). Primera prueba recomendada: sube un artículo con DOI y revisa la tarjeta de metadatos y la lista de evidencia relacionada.
- La calidad de la búsqueda por palabras del título es básica. Si los resultados no son pertinentes para tus artículos de Patología, el siguiente paso es que la IA proponga la consulta (términos MeSH).
