"use client";

// Short synthesized feedback sounds: no audio files to load or license.
// Correct = two rising notes ("띠링"), wrong = one low note ("퉁").

let enabled = true;
let ctx: AudioContext | null = null;

export function setSoundEnabled(on: boolean) {
  enabled = on;
}

export function playCorrect() {
  tone(880, 0, 0.09);
  tone(1320, 0.09, 0.09);
}

/** Streak kept / day finished: three rising notes. */
export function playStreak() {
  tone(660, 0, 0.1);
  tone(880, 0.1, 0.1);
  tone(1320, 0.2, 0.22);
}

export function playWrong() {
  tone(196, 0, 0.18);
}

function context(): AudioContext | null {
  if (ctx) return ctx;
  const Ctor = typeof AudioContext === "undefined" ? undefined : AudioContext;
  if (!Ctor) return null;
  // iOS 17+: "ambient" makes Web Audio follow the silent switch.
  const session = (navigator as Navigator & { audioSession?: { type: string } }).audioSession;
  if (session) session.type = "ambient";
  ctx = new Ctor();
  return ctx;
}

function tone(freq: number, delay: number, length: number) {
  if (!enabled) return;
  const ac = context();
  if (!ac) return;
  if (ac.state === "suspended") void ac.resume();

  const at = ac.currentTime + delay;
  const osc = ac.createOscillator();
  const gain = ac.createGain();
  osc.type = "sine";
  osc.frequency.setValueAtTime(freq, at);
  gain.gain.setValueAtTime(0.2, at);
  gain.gain.exponentialRampToValueAtTime(0.001, at + length);
  osc.connect(gain);
  gain.connect(ac.destination);
  osc.start(at);
  osc.stop(at + length + 0.02);
}
