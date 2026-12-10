// Redactor de tesis (integración de TesisLab Pro en SCI·VALID).
// Tipos, plantillas, formatos de cita y utilidades compartidas por el
// navegador y el servidor. Texto visible en español.

export const CITATION_STYLES = ["Vancouver", "APA 7", "IEEE", "Chicago", "MLA"] as const;
export type CitationStyle = (typeof CITATION_STYLES)[number];

export interface ThesisConfig {
  titulo: string;
  autor: string;
  inst: string;
  carrera: string;
  facultad: string;
  director: string;
  anio: string;
  ciudad: string;
  citas: CitationStyle;
  enfoque: string;
  tipo: string;
  disenio: string;
  keywords: string;
  resumen: string;
  abstract: string;
  /** Logo de Anatomía Patológica · Hospital General León en la portada del Word. */
  logo: boolean;
}

export interface ThesisSection {
  id: string;
  tag: string;
  label: string;
  instr: string;
}

export type RefType = "articulo" | "libro" | "capitulo" | "tesis" | "web" | "informe" | "otro";
export interface ThesisRef {
  id: string;
  tipo: RefType;
  anio: string;
  autores: string;
  titulo: string;
  fuente: string;
  vols: string;
  doi: string;
  pmid?: string;
}

export interface ThesisProjectData {
  config: ThesisConfig;
  template: string | null;
  secs: ThesisSection[];
  text: Record<string, string>;
  done: string[];
  refs: ThesisRef[];
}

export const emptyConfig = (): ThesisConfig => ({
  titulo: "", autor: "", inst: "", carrera: "", facultad: "", director: "", anio: String(new Date().getFullYear()), ciudad: "",
  citas: "Vancouver", enfoque: "", tipo: "", disenio: "", keywords: "", resumen: "", abstract: "", logo: false,
});
export const emptyProject = (): ThesisProjectData => ({ config: emptyConfig(), template: null, secs: [], text: {}, done: [], refs: [] });

export interface ThesisTemplate {
  name: string;
  icon: string;
  desc: string;
  secs: { tag: string; label: string; instr: string }[];
}

/** Plantillas: dos médicas nuevas + las seis originales de TesisLab Pro (texto sin cambios). */
export const TEMPLATES: Record<string, ThesisTemplate> = {
  medica: {
    name: "Especialidad médica · Protocolo clínico",
    icon: "🩺",
    desc: "Formato habitual de tesis de especialidad en México: antecedentes, PICO, justificación, material y métodos, aspectos éticos y Vancouver.",
    secs: [
      { tag: "PORTADA", label: "Portada", instr: "Institución, sede hospitalaria, especialidad, título, tesista, asesor(es) de tesis, ciudad y año." },
      { tag: "I", label: "Resumen estructurado", instr: "Máx. 300 palabras con apartados: Antecedentes, Objetivo, Material y métodos, Resultados, Conclusiones. 3 a 6 palabras clave (preferentemente términos MeSH/DeCS). REDÁCTALO AL FINAL." },
      { tag: "II", label: "Marco teórico y antecedentes", instr: "Definición del problema de salud, epidemiología (de preferencia con datos de México), fisiopatología relevante y estudios previos que fundamentan la pregunta. Cita con números (Vancouver)." },
      { tag: "III", label: "Planteamiento del problema", instr: "Describe el vacío de conocimiento y formula la pregunta de investigación en formato PICO (población, intervención/exposición, comparación, desenlace)." },
      { tag: "IV", label: "Justificación", instr: "Magnitud, trascendencia, vulnerabilidad y factibilidad del estudio en tu sede; beneficio para los pacientes y el servicio." },
      { tag: "V", label: "Hipótesis", instr: "Hipótesis de trabajo (alterna) y nula, si el diseño las requiere. Los estudios descriptivos pueden no requerir hipótesis: indícalo." },
      { tag: "VI", label: "Objetivos", instr: "Objetivo general (uno, verbo en infinitivo) y 3 a 5 objetivos específicos medibles que se desprendan de él." },
      { tag: "VII", label: "Material y métodos", instr: "Tipo y diseño del estudio; lugar y periodo; universo y muestra; criterios de inclusión, exclusión y eliminación; cálculo del tamaño de muestra con su fórmula y supuestos; definición y operacionalización de variables (tabla); procedimientos; análisis estadístico (pruebas, nivel de significancia, programa)." },
      { tag: "VIII", label: "Aspectos éticos", instr: "Clasificación del riesgo según el Reglamento de la Ley General de Salud en Materia de Investigación para la Salud; consentimiento informado o justificación de su dispensa; confidencialidad de los datos; Declaración de Helsinki; aprobación del comité de ética e investigación." },
      { tag: "IX", label: "Recursos y cronograma", instr: "Recursos humanos, materiales y financieros; cronograma de actividades (puede ir como tabla en anexos)." },
      { tag: "X", label: "Resultados", instr: "Descripción de la población y resultados por objetivo, con tablas y figuras numeradas. Sin interpretar." },
      { tag: "XI", label: "Discusión", instr: "Interpreta los hallazgos, compáralos con la literatura, explica diferencias y reconoce limitaciones y sesgos." },
      { tag: "XII", label: "Conclusiones", instr: "Responde a cada objetivo y a la hipótesis. Breve y sin repetir resultados." },
      { tag: "XIII", label: "Referencias bibliográficas", instr: "Estilo Vancouver, numeradas por orden de aparición en el texto." },
      { tag: "XIV", label: "Anexos", instr: "Hoja de recolección de datos, carta de consentimiento informado, operacionalización de variables, cronograma, dictamen del comité." },
    ],
  },
  patologia: {
    name: "Anatomía Patológica · Prueba diagnóstica / estudio morfológico",
    icon: "🔬",
    desc: "Estudios con material de archivo, histopatología e inmunohistoquímica; concordancia y rendimiento diagnóstico (STARD/REMARK).",
    secs: [
      { tag: "PORTADA", label: "Portada", instr: "Institución, servicio de Anatomía Patológica, especialidad, título, tesista, asesor(es), ciudad y año." },
      { tag: "I", label: "Resumen estructurado", instr: "Antecedentes, Objetivo, Material y métodos (casos, técnicas, estándar de referencia), Resultados (con medidas de concordancia o rendimiento e IC 95 %), Conclusiones. Palabras clave MeSH." },
      { tag: "II", label: "Marco teórico y antecedentes", instr: "Entidad o neoplasia estudiada: clasificación vigente (OMS), morfología, inmunofenotipo o perfil molecular, importancia pronóstica o terapéutica y estudios previos." },
      { tag: "III", label: "Planteamiento del problema y pregunta", instr: "Vacío diagnóstico o pronóstico concreto en la práctica del servicio. Pregunta en formato PICO (para prueba diagnóstica: prueba índice, estándar de referencia, población, desenlace)." },
      { tag: "IV", label: "Justificación", instr: "Utilidad diagnóstica, terapéutica o pronóstica; volumen de casos del archivo; disponibilidad de técnicas; factibilidad en el tiempo de la residencia." },
      { tag: "V", label: "Hipótesis y objetivos", instr: "Hipótesis (si aplica), objetivo general y objetivos específicos medibles (p. ej., sensibilidad, especificidad, concordancia kappa, asociación con variables clinicopatológicas)." },
      { tag: "VI", label: "Material y métodos", instr: "Diseño; periodo y fuente de casos (archivo de bloques y laminillas); criterios de inclusión, exclusión y eliminación; revisión histológica (número de patólogos, cegamiento, criterios diagnósticos); técnicas (IHQ: clona, dilución, recuperación antigénica, controles, criterios de positividad); estándar de referencia; variables; tamaño de muestra; análisis estadístico (kappa, sensibilidad, especificidad, VPP, VPN con IC 95 %, pruebas de asociación). Reporte conforme a STARD o REMARK." },
      { tag: "VII", label: "Aspectos éticos", instr: "Uso de material de archivo y expedientes; anonimización de casos; clasificación del riesgo; dispensa o consentimiento informado; aprobación del comité." },
      { tag: "VIII", label: "Resultados", instr: "Características de los casos; hallazgos morfológicos e inmunohistoquímicos; tablas de contingencia; medidas de concordancia o rendimiento diagnóstico con IC 95 %; figuras con microfotografías numeradas (tinción y aumento)." },
      { tag: "IX", label: "Discusión", instr: "Comparación con series publicadas, explicación de discordancias, implicaciones para el diagnóstico de rutina, limitaciones (selección, preanalítica, variabilidad interobservador)." },
      { tag: "X", label: "Conclusiones", instr: "Respuesta a cada objetivo y recomendación práctica para el servicio." },
      { tag: "XI", label: "Referencias bibliográficas", instr: "Estilo Vancouver, numeradas por orden de aparición." },
      { tag: "XII", label: "Anexos", instr: "Hoja de recolección, protocolo de técnicas (IHQ), carta de dispensa o consentimiento, dictamen del comité, microfotografías adicionales." },
    ],
  },
  imryd: {
    name: "IMRyD · Cuantitativa / Experimental",
    icon: "🔬",
    desc: "Introducción · Métodos · Resultados · Discusión. La más usada en ciencias exactas, salud e ingeniería.",
    secs: [
      { tag: "PORTADA", label: "Portada", instr: "Incluye: título completo, nombre del autor, institución, facultad, carrera, año. No lleva número de página." },
      { tag: "OPT", label: "Dedicatoria y Agradecimientos", instr: "Sección opcional. Breve dedicatoria personal y agradecimientos institucionales." },
      { tag: "I", label: "Resumen / Abstract", instr: "Máx. 300 palabras. Cuatro partes: (1) Objetivo, (2) Metodología, (3) Resultados principales, (4) Conclusión. Incluye 5–7 palabras clave. REDÁCTA AL FINAL." },
      { tag: "II", label: "Introducción", instr: "Contextualiza el problema. Muestra la importancia del estudio. Presenta los objetivos en forma general. Da una vista panorámica de la estructura del documento. Máx. 3 páginas." },
      { tag: "III", label: "Planteamiento del Problema", instr: "(1) Descripción del problema: situación actual, síntomas, causas. (2) Formulación del problema: pregunta principal de investigación. (3) Sistematización: preguntas específicas (una por objetivo específico)." },
      { tag: "IV", label: "Objetivos de Investigación", instr: "Objetivo General: UNO solo, verbo en infinitivo (Determinar, Analizar, Evaluar, Establecer...). Objetivos Específicos: 3–5, se derivan del general, responden cada pregunta específica." },
      { tag: "V", label: "Justificación", instr: "Argumento de por qué es importante la investigación. Incluye: (1) Justificación teórica, (2) Justificación práctica, (3) Justificación metodológica, (4) Justificación social." },
      { tag: "VI", label: "Marco Teórico", instr: "(1) Antecedentes: 5–10 estudios previos similares (nacionales e internacionales). (2) Bases teóricas: teorías que fundamentan el estudio, autores principales. (3) Definición de términos clave." },
      { tag: "VII", label: "Hipótesis", instr: "Hipótesis general e hipótesis específicas. Deben ser enunciados afirmativos verificables. Operacionalización de variables si aplica." },
      { tag: "VIII", label: "Metodología", instr: "(1) Enfoque y tipo de investigación. (2) Diseño de investigación. (3) Población, muestra y muestreo. (4) Técnicas e instrumentos de recolección. (5) Validez y confiabilidad. (6) Procedimiento. (7) Análisis estadístico." },
      { tag: "IX", label: "Resultados", instr: "Presenta hallazgos objetivamente con tablas y figuras numeradas. No interpretes. Responde a cada objetivo específico. Usa estadísticos descriptivos (media, frecuencias, %) e inferenciales si aplica." },
      { tag: "X", label: "Discusión", instr: "Interpreta y contextualiza los resultados. Compara con estudios anteriores del marco teórico. Explica hallazgos inesperados. Reconoce limitaciones del estudio." },
      { tag: "XI", label: "Conclusiones", instr: "Responde directamente a cada objetivo. Sé conciso. No repitas los resultados. Confirma o rechaza hipótesis. Máx. 1 página." },
      { tag: "XII", label: "Recomendaciones", instr: "Sugerencias prácticas basadas en los hallazgos. Dirigidas a: la institución, futuros investigadores, tomadores de decisiones." },
      { tag: "XIII", label: "Referencias Bibliográficas", instr: "Lista completa de TODAS las fuentes citadas en el texto. Formato consistente según el estilo elegido." },
      { tag: "XIV", label: "Anexos", instr: "Instrumentos de recolección, tablas extensas, autorizaciones, fotografías y materiales complementarios." },
    ],
  },
  servqual: {
    name: "SERVQUAL · Calidad de Servicio",
    icon: "💼",
    desc: "Modelo de Parasuraman, Zeithaml y Berry. 5 dimensiones: Tangibilidad, Fiabilidad, Capacidad de respuesta, Seguridad, Empatía.",
    secs: [
      { tag: "PORTADA", label: "Portada", instr: "Datos de identificación completos." },
      { tag: "I", label: "Resumen / Abstract", instr: "Máx. 300 palabras. Menciona el modelo SERVQUAL, las dimensiones evaluadas, el contexto y hallazgos clave. Palabras clave: calidad de servicio, SERVQUAL, dimensiones, brecha." },
      { tag: "II", label: "Introducción", instr: "Introduce el contexto del servicio estudiado (restaurante, hospital, empresa, etc.). Justifica la importancia de medir la calidad. Plantea el problema general." },
      { tag: "III", label: "Planteamiento del Problema", instr: "Describe la brecha de calidad detectada entre las expectativas y percepciones de los usuarios. Formula la pregunta de investigación principal y las preguntas específicas por dimensión." },
      { tag: "IV", label: "Objetivos", instr: "General: Evaluar la calidad del servicio de [organización] según el modelo SERVQUAL. Específicos (uno por dimensión): (1) Evaluar la tangibilidad, (2) Evaluar la fiabilidad, (3) Evaluar la capacidad de respuesta, (4) Evaluar la seguridad, (5) Evaluar la empatía." },
      { tag: "V", label: "Justificación", instr: "Teórica: aplicación del modelo SERVQUAL. Práctica: mejora del servicio en la organización. Social: beneficio directo a los usuarios. Metodológica: instrumento estandarizado y validado." },
      { tag: "VI", label: "Marco Teórico", instr: "(1) Antecedentes nacionales e internacionales de estudios SERVQUAL. (2) Calidad de servicio: concepto y modelos. (3) Modelo SERVQUAL: historia, fundamentos, 22 ítems, 5 dimensiones (Tangibilidad, Fiabilidad, Capacidad de respuesta, Seguridad, Empatía). (4) Brechas del servicio (Gap model). (5) Satisfacción del cliente." },
      { tag: "VII", label: "Hipótesis", instr: "Hi: La calidad del servicio en [organización] es [deficiente/regular/buena] según el modelo SERVQUAL. Hipótesis específicas por dimensión." },
      { tag: "VIII", label: "Metodología", instr: "Enfoque: cuantitativo. Tipo: descriptivo. Diseño: no experimental transversal. Población y muestra. Instrumento: cuestionario SERVQUAL adaptado, escala Likert 1–5 o 1–7. Validez de contenido (juicio de expertos). Confiabilidad: Alfa de Cronbach. Procedimiento de aplicación. Análisis: estadísticos descriptivos, brechas (P–E)." },
      { tag: "IX", label: "Resultados", instr: "Presenta resultados por cada dimensión: (1) Tangibilidad, (2) Fiabilidad, (3) Capacidad de respuesta, (4) Seguridad, (5) Empatía. Tablas de frecuencias, medias, desviación estándar. Brecha = Percepción – Expectativa. Nivel de calidad general." },
      { tag: "X", label: "Discusión", instr: "Interpreta las brechas encontradas. Identifica las dimensiones con mayor y menor déficit. Compara con estudios previos del marco teórico. Analiza causas de las brechas." },
      { tag: "XI", label: "Conclusiones", instr: "Responde a cada objetivo. Indica el nivel general de calidad. Confirma o rechaza hipótesis. Señala las dimensiones críticas." },
      { tag: "XII", label: "Recomendaciones", instr: "Estrategias de mejora específicas por dimensión. Dirigidas a la gerencia. Priorizadas por urgencia e impacto." },
      { tag: "XIII", label: "Referencias", instr: "Incluye: Parasuraman, A., Zeithaml, V. A., & Berry, L. L. (1985, 1988, 1994). Y todos los antecedentes citados." },
      { tag: "XIV", label: "Anexos", instr: "Cuestionario SERVQUAL aplicado (expectativas y percepciones). Tablas de Alpha de Cronbach. Matriz de validación de expertos. Autorizaciones." },
    ],
  },
  cualitativa: {
    name: "Cualitativa · Ciencias Sociales",
    icon: "🔠",
    desc: "Fenomenología, etnografía, teoría fundamentada. Explora experiencias, significados y perspectivas subjetivas.",
    secs: [
      { tag: "PORTADA", label: "Portada", instr: "Datos completos de identificación." },
      { tag: "I", label: "Resumen", instr: "Máx. 300 palabras. Enfatiza el enfoque cualitativo, el método (fenomenología, etnografía, etc.), los participantes y los hallazgos principales." },
      { tag: "II", label: "Introducción", instr: "Presenta el fenómeno estudiado desde la perspectiva de los participantes. Contexto y relevancia social." },
      { tag: "III", label: "Planteamiento del Problema", instr: "Describe el fenómeno de interés. Formula preguntas abiertas (¿Cómo?, ¿Qué?, ¿Por qué? desde la perspectiva de los participantes)." },
      { tag: "IV", label: "Preguntas de Investigación", instr: "Pregunta central: amplia, abierta, orienta todo el estudio. Preguntas auxiliares: profundizan aspectos específicos. No buscan números, buscan comprensión." },
      { tag: "V", label: "Objetivos", instr: "Usan verbos como: explorar, comprender, describir, interpretar, analizar, descubrir, generar. No \"medir\" ni \"cuantificar\"." },
      { tag: "VI", label: "Justificación", instr: "Valor teórico, conveniencia práctica, relevancia social, implicaciones para la comprensión del fenómeno, utilidad metodológica." },
      { tag: "VII", label: "Marco Teórico / Referencial", instr: "Antecedentes del estudio. Teorías y conceptos clave. Perspectiva teórica adoptada (fenomenológica, interpretativista, constructivista, etc.)." },
      { tag: "VIII", label: "Metodología Cualitativa", instr: "(1) Enfoque cualitativo y justificación. (2) Diseño: fenomenología / grounded theory / etnografía / narrativo. (3) Escenario y participantes (criterios de selección, saturación teórica). (4) Técnicas: entrevistas semiestructuradas, observación, grupos focales. (5) Guía de entrevista. (6) Análisis: codificación abierta, axial, selectiva; triangulación." },
      { tag: "IX", label: "Análisis e Interpretación", instr: "Presenta categorías y subcategorías emergentes. Incluye citas textuales de participantes entre comillas con código de participante (P1, P2...). Interpreta el significado de los hallazgos. Usa matrices y redes conceptuales." },
      { tag: "X", label: "Resultados / Hallazgos", instr: "Describe los principales hallazgos por categoría. Integra las voces de los participantes con la interpretación del investigador." },
      { tag: "XI", label: "Discusión", instr: "Relaciona hallazgos con el marco teórico. Contrasta con estudios previos. Reflexión crítica sobre el proceso investigativo." },
      { tag: "XII", label: "Conclusiones", instr: "Responde a las preguntas de investigación. No generaliza más allá del contexto estudiado (transferibilidad, no generalización)." },
      { tag: "XIII", label: "Referencias", instr: "Formato APA 7, principalmente autores del enfoque cualitativo elegido." },
      { tag: "XIV", label: "Anexos", instr: "Guía de entrevista, consentimientos informados, matrices de análisis, ejemplo de transcripción." },
    ],
  },
  educacion: {
    name: "Educación · Pedagogía",
    icon: "📚",
    desc: "Investigación educativa, propuestas pedagógicas, intervenciones didácticas, mejora del aprendizaje.",
    secs: [
      { tag: "PORTADA", label: "Portada", instr: "Datos completos de identificación." },
      { tag: "I", label: "Resumen", instr: "Contexto educativo, problema pedagógico, propuesta de solución y resultados. Máx. 300 palabras." },
      { tag: "II", label: "Introducción", instr: "Describe el contexto educativo (institución, nivel, área). Presenta el problema pedagógico. Anticipa la propuesta." },
      { tag: "III", label: "Planteamiento del Problema", instr: "Problema pedagógico identificado con evidencias. Causas y efectos en el proceso enseñanza-aprendizaje. Pregunta de investigación." },
      { tag: "IV", label: "Objetivos", instr: "General: orientado a mejorar el proceso educativo. Específicos: (1) Diagnosticar, (2) Diseñar la propuesta, (3) Aplicar, (4) Evaluar los resultados." },
      { tag: "V", label: "Justificación", instr: "Importancia para el aprendizaje de los estudiantes. Alineación con el currículo nacional. Beneficios para docentes, estudiantes e institución. Innovación pedagógica." },
      { tag: "VI", label: "Marco Teórico", instr: "Teorías del aprendizaje relevantes (Vygotsky, Piaget, Ausubel, Bruner...). Enfoque pedagógico adoptado. Antecedentes de investigaciones educativas similares. Conceptos clave." },
      { tag: "VII", label: "Metodología", instr: "Tipo: investigación-acción / cuasi-experimental / descriptivo. Población: institución, nivel educativo, número de estudiantes. Muestra. Instrumentos: pruebas de diagnóstico, rúbricas, encuestas de satisfacción. Validez y confiabilidad." },
      { tag: "VIII", label: "Propuesta Pedagógica / Intervención", instr: "Describe la estrategia, recurso didáctico o programa de intervención. Plan de unidades o sesiones. Materiales y recursos TIC. Cronograma. Evaluación de la propuesta." },
      { tag: "IX", label: "Resultados", instr: "Resultados del diagnóstico inicial. Resultados tras la intervención. Comparación pre-test y post-test. Tablas de calificaciones, porcentajes de mejora." },
      { tag: "X", label: "Discusión", instr: "Interpreta los cambios en el aprendizaje. Contrasta con la teoría pedagógica. Analiza factores que facilitaron u obstaculizaron la mejora." },
      { tag: "XI", label: "Conclusiones", instr: "Responde a cada objetivo. ¿Se logró la mejora esperada? Impacto de la propuesta. Contribución al campo educativo." },
      { tag: "XII", label: "Recomendaciones", instr: "Para docentes, directivos, familias y futuros investigadores en educación." },
      { tag: "XIII", label: "Referencias", instr: "APA 7 para ciencias de la educación. Incluir autores clásicos y recientes (últimos 5 años)." },
      { tag: "XIV", label: "Anexos", instr: "Instrumentos de evaluación, rúbricas, material didáctico, sesiones de aprendizaje, autorizaciones, fotografías de la aplicación." },
    ],
  },
  caso: {
    name: "Estudio de Caso",
    icon: "📋",
    desc: "Análisis profundo de una organización, situación o fenómeno específico. Muy usado en administración y derecho.",
    secs: [
      { tag: "PORTADA", label: "Portada", instr: "Datos de identificación." },
      { tag: "I", label: "Resumen Ejecutivo", instr: "Síntesis del caso: contexto, problema identificado, metodología de análisis, hallazgos clave y recomendaciones. Máx. 300 palabras." },
      { tag: "II", label: "Introducción", instr: "Presenta el caso. Justifica su selección e importancia. Establece el objetivo del estudio." },
      { tag: "III", label: "Descripción del Caso", instr: "Información completa de la organización/sujeto/situación: historia, contexto, estructura, productos/servicios, mercado, situación actual." },
      { tag: "IV", label: "Identificación del Problema", instr: "Problema o situación central del caso. Síntomas observables vs. causas raíz. Importancia de resolver el problema. Áreas afectadas." },
      { tag: "V", label: "Objetivos", instr: "General: analizar el caso para proponer soluciones a [problema]. Específicos: identificar causas, evaluar alternativas, proponer plan de acción." },
      { tag: "VI", label: "Marco Teórico", instr: "Teorías y modelos aplicables (gestión, administración, derecho, etc.). Herramientas de análisis: FODA, PESTEL, 5 Fuerzas de Porter, Cadena de valor, etc. Conceptos clave." },
      { tag: "VII", label: "Metodología del Estudio de Caso", instr: "Tipo de estudio de caso (Yin: explicativo, exploratorio, descriptivo). Fuentes de evidencia: entrevistas, documentos, observación directa. Triangulación. Protocolo de análisis." },
      { tag: "VIII", label: "Análisis del Caso", instr: "Aplica las herramientas teóricas al caso. FODA, PESTEL, análisis de causa-efecto (Ishikawa), análisis financiero. Identifica factores críticos." },
      { tag: "IX", label: "Resultados / Hallazgos", instr: "Principales hallazgos del análisis. Responde a cada objetivo específico. Usa evidencias del caso." },
      { tag: "X", label: "Alternativas de Solución", instr: "Propone 2–3 alternativas con análisis de pros, contras, costos y viabilidad. Justifica la alternativa recomendada con criterios claros." },
      { tag: "XI", label: "Discusión", instr: "Implicaciones teóricas del caso. Aplicabilidad a otros contextos similares. Limitaciones del estudio." },
      { tag: "XII", label: "Conclusiones y Recomendaciones", instr: "Conclusiones del análisis. Plan de acción recomendado con responsables, plazos y métricas de éxito." },
      { tag: "XIII", label: "Referencias", instr: "Bibliografía utilizada en el análisis." },
      { tag: "XIV", label: "Anexos", instr: "Documentos del caso, datos financieros, entrevistas, matrices de análisis, información complementaria." },
    ],
  },
  blank: {
    name: "En blanco · Personalizado",
    icon: "⬜",
    desc: "Estructura completamente libre. Ideal si tu universidad tiene un formato propio.",
    secs: [
    ],
  },
};

export const newId = (p = "s") => `${p}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;

export function sectionsFromTemplate(key: string): ThesisSection[] {
  return (TEMPLATES[key]?.secs ?? []).map((s) => ({ id: newId("sec"), ...s }));
}

export function wordCount(text: string | undefined): number {
  const t = (text ?? "").trim();
  return t ? t.split(/\s+/).length : 0;
}

export function progress(p: ThesisProjectData) {
  const total = p.secs.length;
  const done = p.done.filter((id) => p.secs.some((s) => s.id === id)).length;
  const words = p.secs.reduce((a, s) => a + wordCount(p.text[s.id]), 0) + wordCount(p.config.resumen);
  return { total, done, words, refs: p.refs.length, pct: total ? Math.round((done / total) * 100) : 0 };
}

// ── Referencias ──────────────────────────────────────────────────────

/** Segmentos con cursiva para poder dibujarlos en HTML o en Word. */
export type RefPart = { text: string; italic?: boolean };

const authorsList = (a: string) => a.split(/;\s*/).map((x) => x.trim()).filter(Boolean);
const doiLink = (r: ThesisRef) => (r.doi ? (/^https?:/i.test(r.doi) ? r.doi : `https://doi.org/${r.doi.replace(/^doi:\s*/i, "")}`) : "");

export function formatRefParts(r: ThesisRef, style: CitationStyle): RefPart[] {
  const a = r.autores.trim() || "Autor A";
  const y = r.anio.trim() || "s.f.";
  const t = r.titulo.trim().replace(/\.$/, "") || "Sin título";
  const src = r.fuente.trim();
  const vol = r.vols.trim();
  const link = doiLink(r);
  switch (style) {
    case "Vancouver": {
      const names = authorsList(a);
      const shown = names.length > 6 ? `${names.slice(0, 6).join(", ")}, et al` : names.join(", ");
      return [{ text: `${shown}. ${t}. ` }, ...(src ? [{ text: src, italic: true }, { text: ". " }] : []), { text: `${y}${vol ? `;${vol}` : ""}.` }, ...(link ? [{ text: ` ${link}` }] : []), ...(r.pmid ? [{ text: ` PMID: ${r.pmid}.` }] : [])];
    }
    case "IEEE":
      return [{ text: `${authorsList(a).join(", ")}, "${t}," ` }, ...(src ? [{ text: src, italic: true }, { text: ", " }] : []), { text: `${vol ? `${vol}, ` : ""}${y}.` }, ...(link ? [{ text: ` ${link}` }] : [])];
    case "Chicago":
      return [{ text: `${authorsList(a).join(", ")}. ${y}. "${t}." ` }, ...(src ? [{ text: src, italic: true }, { text: " " }] : []), { text: `${vol ? `${vol}.` : ""}` }, ...(link ? [{ text: ` ${link}` }] : [])];
    case "MLA":
      return [{ text: `${authorsList(a).join(", ")}. "${t}." ` }, ...(src ? [{ text: src, italic: true }, { text: ", " }] : []), { text: `${vol ? `${vol}, ` : ""}${y}.` }, ...(link ? [{ text: ` ${link}` }] : [])];
    default: // APA 7
      return [{ text: `${authorsList(a).join(", ")} (${y}). ${t}. ` }, ...(src ? [{ text: src, italic: true }, { text: vol ? `, ${vol}. ` : ". " }] : vol ? [{ text: `${vol}. ` }] : []), ...(link ? [{ text: link }] : [])];
  }
}
export const formatRef = (r: ThesisRef, style: CitationStyle) => formatRefParts(r, style).map((p) => p.text).join("").replace(/\s+/g, " ").trim();

/** Autores de una búsqueda por DOI/PMID ("Pérez A", "López B") → formato del formulario. */
export const joinAuthors = (names: string[]) => names.map((n) => n.trim()).filter(Boolean).join("; ");

// ── Marcas de formato del editor ─────────────────────────────────────
// **negrita** y _cursiva_ (las mismas marcas que usaba TesisLab Pro).
export type InlinePart = { text: string; bold?: boolean; italic?: boolean };
export function parseInline(line: string): InlinePart[] {
  const out: InlinePart[] = [];
  const re = /\*\*(.+?)\*\*|_(.+?)_/g;
  let last = 0;
  for (let m: RegExpExecArray | null; (m = re.exec(line)); ) {
    if (m.index > last) out.push({ text: line.slice(last, m.index) });
    out.push(m[1] !== undefined ? { text: m[1], bold: true } : { text: m[2]!, italic: true });
    last = m.index + m[0].length;
  }
  if (last < line.length) out.push({ text: line.slice(last) });
  return out;
}
export const paragraphs = (text: string) => text.split(/\n{2,}|\r?\n/).map((p) => p.trim()).filter(Boolean);
