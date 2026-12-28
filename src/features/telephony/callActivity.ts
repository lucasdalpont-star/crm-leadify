const RESULT_LABELS: ReadonlyMap<string, string> = new Map([
  ["NORMAL_CLEARING", "Atendida"],
  ["NO_ANSWER", "Não atendida"],
  ["USER_BUSY", "Ocupado"],
  ["UNALLOCATED_NUMBER", "Número não encontrado"],
  ["NUMBER_CHANGED", "Caixa postal"],
  ["ORIGINATOR_CANCEL", "Cancelada"],
  ["ALLOTTED_TIMEOUT", "Tempo esgotado"],
]);

const SECONDS_PER_MINUTE = 60;

export function callResult(duration: number, hangupCause: string): string {
  if (hangupCause === "NORMAL_CLEARING" && duration === 0) return "Não atendida";
  return RESULT_LABELS.get(hangupCause) ?? "Não completada";
}

export function callDuration(seconds: number): string {
  const minutes = Math.floor(seconds / SECONDS_PER_MINUTE);
  const rest = seconds % SECONDS_PER_MINUTE;
  return minutes === 0 ? `${rest} s` : `${minutes} min ${rest} s`;
}

export function callMinutes(seconds: number): number {
  return Math.ceil(seconds / SECONDS_PER_MINUTE);
}

function escapeHtml(text: string): string {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function httpsUrl(raw: string | null | undefined): string | null {
  const url = raw == null ? null : URL.parse(raw);
  return url?.protocol === "https:" ? url.href : null;
}

export function callNote(input: {
  number: string;
  duration: number;
  hangupCause: string;
  recordUrl: string | null | undefined;
}): string {
  const lines = [
    `Resultado: ${callResult(input.duration, input.hangupCause)}`,
    `Duração: ${callDuration(input.duration)}`,
    `Número: ${escapeHtml(input.number)}`,
  ].map((line) => `<p>${line}</p>`);
  const recording = input.duration > 0 ? httpsUrl(input.recordUrl) : null;
  if (recording !== null)
    lines.push(`<p><a href="${escapeHtml(recording)}">Ouvir gravação</a></p>`);
  return lines.join("");
}
