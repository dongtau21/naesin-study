"use client";

// Short synthesized feedback sounds: no audio files to load or license.
// Correct = two rising notes ("띠링"), wrong = one low note ("퉁").

let enabled = true;
let ctx: AudioContext | null = null;
/** 상점에서 끼운 소리 (s-xylo · s-8bit · s-music, 없으면 기본 띠링) */
let pack: string | undefined;

export function setSoundEnabled(on: boolean) {
  enabled = on;
}
export function setSoundPack(id: string | undefined) {
  pack = id;
}

export function playCorrect() {
  if (pack === "s-xylo") {
    tone(1047, 0, 0.12, "triangle");
    tone(1568, 0.08, 0.16, "triangle");
  } else if (pack === "s-8bit") {
    tone(523, 0, 0.06, "square", 0.08);
    tone(659, 0.06, 0.06, "square", 0.08);
    tone(1047, 0.12, 0.12, "square", 0.08);
  } else if (pack === "s-music") {
    tone(1319, 0, 0.3);
    tone(1568, 0.12, 0.3);
    tone(2093, 0.24, 0.45);
  } else {
    tone(880, 0, 0.09);
    tone(1320, 0.09, 0.09);
  }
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

function tone(freq: number, delay: number, length: number, type: OscillatorType = "sine", volume = 0.2) {
  if (!enabled) return;
  const ac = context();
  if (!ac) return;
  if (ac.state === "suspended") void ac.resume();

  const at = ac.currentTime + delay;
  const osc = ac.createOscillator();
  const gain = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, at);
  gain.gain.setValueAtTime(volume, at);
  gain.gain.exponentialRampToValueAtTime(0.001, at + length);
  osc.connect(gain);
  gain.connect(ac.destination);
  osc.start(at);
  osc.stop(at + length + 0.02);
}
