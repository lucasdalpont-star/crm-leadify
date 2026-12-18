export const RECORDER_MIME_CANDIDATES = [
  "audio/ogg;codecs=opus",
  "audio/webm;codecs=opus",
  "audio/ogg",
  "audio/webm",
  "audio/mp4",
] as const;

export function pickRecorderMimeType(isSupported: (mime: string) => boolean): string | null {
  return RECORDER_MIME_CANDIDATES.find((mime) => isSupported(mime)) ?? null;
}

export function detectRecorderMimeType(): string | null {
  if (typeof MediaRecorder === "undefined") return null;
  return pickRecorderMimeType((mime) => MediaRecorder.isTypeSupported(mime));
}

export function extensionForMime(mime: string): string {
  const base = mime.split(";")[0]?.trim().toLowerCase() ?? "";
  if (base === "audio/ogg") return "ogg";
  if (base === "audio/webm") return "webm";
  if (base === "audio/mp4") return "m4a";
  if (base === "audio/mpeg") return "mp3";
  return "bin";
}

export function voiceFileName(mime: string, now: Date = new Date()): string {
  return `voz-${now.getTime()}.${extensionForMime(mime)}`;
}
