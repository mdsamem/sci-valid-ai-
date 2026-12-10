// Puntuación y veredicto DETERMINISTAS a partir de lo que la IA evaluó.
// La IA no decide el veredicto: lo calculan estas reglas, que son públicas.
import { FINER, type ThesisResult, type ThesisVerdict } from "@/types/thesis";

export function scoreThesis(r: Pick<ThesisResult, "finer" | "redFlags">): ThesisResult["scoring"] {
  const scored = FINER.map((f) => ({ ...f, score: r.finer.find((x) => x.key === f.key)?.score ?? null })).filter((f) => f.score != null);
  if (scored.length < 4) return { overall: null, verdict: null, verdictReason: "No hay datos suficientes para calificar al menos 4 de los 5 criterios FINER." };
  const wsum = scored.reduce((a, f) => a + f.weight, 0);
  const overall = Math.round(scored.reduce((a, f) => a + f.weight * f.score!, 0) / wsum);

  const score = (k: string) => r.finer.find((x) => x.key === k)?.score ?? null;
  const ethics = r.redFlags.some((f) => f.severity === "ALTA" && f.category === "ETICA") || (score("ETICO") ?? 100) < 40;
  const infeasible = (score("FACTIBLE") ?? 100) < 40;
  const highFlags = r.redFlags.filter((f) => f.severity === "ALTA").length;

  let verdict: ThesisVerdict = overall >= 75 ? "RECOMENDADO" : overall >= 60 ? "RECOMENDADO_CON_AJUSTES" : overall >= 45 ? "REPLANTEAR" : "NO_RECOMENDADO";
  let verdictReason =
    verdict === "RECOMENDADO"
      ? "Cumple bien los criterios FINER y no hay alertas importantes."
      : verdict === "RECOMENDADO_CON_AJUSTES"
        ? "El tema es viable, pero conviene atender las sugerencias antes de registrar el protocolo."
        : verdict === "REPLANTEAR"
          ? "El tema tiene debilidades importantes; conviene reformularlo con tu asesor."
          : "Con el planteamiento actual es poco probable que la tesis se complete o aporte algo nuevo.";

  if (ethics && (verdict === "RECOMENDADO" || verdict === "RECOMENDADO_CON_AJUSTES")) {
    verdict = "REPLANTEAR";
    verdictReason = "Hay un problema ético importante que debe resolverse antes de continuar.";
  } else if (infeasible && (verdict === "RECOMENDADO" || verdict === "RECOMENDADO_CON_AJUSTES")) {
    verdict = "REPLANTEAR";
    verdictReason = "La factibilidad es baja: con los casos, el tiempo o los recursos previstos es difícil terminarla en la residencia.";
  } else if (verdict === "RECOMENDADO" && highFlags > 0) {
    verdict = "RECOMENDADO_CON_AJUSTES";
    verdictReason = "La puntuación es buena, pero hay alertas importantes que conviene resolver primero.";
  }
  return { overall, verdict, verdictReason };
}
