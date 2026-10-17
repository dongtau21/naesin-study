import { beforeEach, describe, expect, it, vi } from "vitest";

let started: number[] = [];

class FakeContext {
  currentTime = 0;
  state = "running";
  destination = {};
  resume = vi.fn();
  createOscillator() {
    return {
      type: "",
      frequency: { setValueAtTime: vi.fn() },
      connect: vi.fn(() => ({ connect: vi.fn() })),
      start: vi.fn((t: number) => started.push(t)),
      stop: vi.fn(),
    };
  }
  createGain() {
    return {
      gain: { setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() },
      connect: vi.fn(),
    };
  }
}

async function freshSound() {
  vi.resetModules();
  return import("@/lib/sound");
}

beforeEach(() => {
  started = [];
  vi.stubGlobal("AudioContext", FakeContext);
});

describe("sound", () => {
  it("plays two notes for correct and one for wrong", async () => {
    const s = await freshSound();
    s.playCorrect();
    expect(started).toHaveLength(2);
    s.playWrong();
    expect(started).toHaveLength(3);
  });

  it("stays silent when turned off", async () => {
    const s = await freshSound();
    s.setSoundEnabled(false);
    s.playCorrect();
    s.playWrong();
    expect(started).toHaveLength(0);
  });

  it("asks iOS to respect the silent switch", async () => {
    const audioSession = { type: "auto" };
    Object.defineProperty(navigator, "audioSession", { value: audioSession, configurable: true });
    const s = await freshSound();
    s.playCorrect();
    expect(audioSession.type).toBe("ambient");
  });

  it("does nothing without Web Audio", async () => {
    vi.stubGlobal("AudioContext", undefined);
    const s = await freshSound();
    expect(() => s.playCorrect()).not.toThrow();
  });
});
