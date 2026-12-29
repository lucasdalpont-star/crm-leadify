import { resolveAudioContextCtor } from "@/features/deals/winChime";

const NOTES = [880, 1318] as const;
const NOTE_SPACING = 0.12;
const NOTE_DURATION = 0.3;
const PEAK = 0.25;
const SILENCE = 0.0001;
const GESTURES = ["pointerdown", "keydown"] as const;

let context: AudioContext | null = null;

function unlock(): void {
  try {
    const Ctor = resolveAudioContextCtor();
    if (Ctor === undefined) return;
    context ??= new Ctor();
    if (context.state === "suspended") void context.resume();
  } catch {}
}

export function unlockChimeOnGesture(): () => void {
  for (const gesture of GESTURES) window.addEventListener(gesture, unlock);
  return () => {
    for (const gesture of GESTURES) window.removeEventListener(gesture, unlock);
  };
}

export function isChimeReady(): boolean {
  return context?.state === "running";
}

export function playOpenChime(): void {
  const ctx = context;
  if (ctx === null || ctx.state !== "running") return;
  try {
    NOTES.forEach((pitch, i) => {
      const at = ctx.currentTime + i * NOTE_SPACING;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(pitch, at);
      gain.gain.setValueAtTime(SILENCE, at);
      gain.gain.linearRampToValueAtTime(PEAK, at + 0.01);
      gain.gain.exponentialRampToValueAtTime(SILENCE, at + NOTE_DURATION);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(at);
      osc.stop(at + NOTE_DURATION);
    });
  } catch {}
}
