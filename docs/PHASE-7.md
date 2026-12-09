# Fase 7 — Integración con IA (OpenAI)

## Configuración
```bash
# .env.local
LLM_PROVIDER="openai"
OPENAI_API_KEY="sk-..."        # solo servidor; nunca NEXT_PUBLIC_
LLM_MODEL=""                   # vacío = gpt-6.2-sol (recomendado por OpenAI para trabajo diario)
                               # máxima calidad: gpt-6.2-astra
```
Reinicia `npm run dev`. En **Settings → Integrations** debe aparecer *AI model: Connected*. Los análisis nuevos serán **REAL**; los anteriores no cambian (vuelve a subir el PDF para re-analizarlo).

Sin clave (o `LLM_PROVIDER="mock"`), todo sigue como en la Fase 6: el PDF se lee y se clasifica, y los pasos de evaluación quedan *Skipped*. **Nada se simula.**

## Cómo funciona
| Paso | Servicio | Texto que recibe | Resultado |
|---|---|---|---|
| Extracting methodology | `MethodologyService` + `PathologyService` (si se detectó Patología) | Introducción, métodos, caso, resultados | Metodología, validez interna y externa, hallazgos; revisión de Patología (histopatología, IHQ con clon/controles/cutoff, molecular, oncológica) |
| Evaluating statistics | `StatisticalAuditService` | Métodos y resultados | Los 10 elementos con semáforo y explicación |
| Detecting bias | `BiasDetectionService` | Métodos, resultados, discusión | 6 dominios + hasta 3 sesgos propios del estudio |
| Evaluating conclusions | `ConclusionsService` | Todo el artículo | Claims vs Evidence y "Can I trust this paper?" |
| Assessing relevance | `RelevanceService` | Introducción, discusión, conclusiones | Novedad, relevancia clínica e internacional, potencial de cambiar la práctica. *Consistencia con la evidencia* = no evaluable hasta la Fase 8 (se indica en el informe). |
| Generating report | `ScoringService` (sin IA) | — | Puntuación global, nivel de evidencia y **nivel de confianza fijados por la escala**, no por el modelo |

Salvaguardas:
- **Salida estructurada estricta** (Responses API, `text.format: json_schema, strict: true`) y una segunda validación con Zod: rangos 0–100, las 10 claves estadísticas exactas, los 6 dominios de sesgo, todas las claves de Patología. Si falla, un reintento con el error como pista; si vuelve a fallar, el paso falla. Nunca se "arregla" una salida.
- **Citas verificadas**: cada cita debe aparecer literalmente en el PDF. Si no aparece, se elimina y el paso lo dice ("1 quote(s) not found in the PDF were removed"). La página la calcula el sistema.
- **Antiinyección**: el artículo va entre `<paper>…</paper>` como dato; las reglas indican ignorar instrucciones dentro del texto.
- **Reanudable**: cada paso guarda su parte al terminar. Si falla (cuota, red, clave), lo hecho se conserva.
- **Reintentos** solo en 429/5xx/timeout (2 s, 4 s). Clave inválida → mensaje claro.
- `store: false` en cada petición. El texto del artículo **sí se envía a OpenAI**; la pantalla de subida lo indica.
- Se guarda proveedor y modelo de cada análisis (`analyses.modelProvider`, `modelName`).

## Coste
6 llamadas por artículo (5 si no es de Patología), cada una con hasta ~60 000 caracteres del artículo. Revisa precios y límites en tu cuenta de OpenAI antes de un uso intensivo.

## Verificado aquí (sin red, sin clave)
- 55 pruebas (8 nuevas). Formato exacto de la petición a la Responses API y lectura de la respuesta, con un `fetch` falso. Negativa, respuesta incompleta y clave inválida sin reintento. 429/503 con espera. Verificación de citas. Pipeline REAL completo con IA simulada: cita inventada eliminada, página calculada, puntuación 70 con penalización por alerta crítica, confianza por la escala. Reintento por salida fuera de rango. Fallo, conservación y reanudación sin repetir pasos. Mensaje de clave rechazada.

## No verificado aquí
- **Llamadas reales a OpenAI** (no hay red ni clave en este entorno). Primera prueba recomendada: un artículo que conozcas bien. Compara el informe con tu propia lectura.
- La calidad de las evaluaciones depende del modelo. Los prompts están en `src/server/ai/services/*.ts`, uno por servicio, para poder ajustarlos.
