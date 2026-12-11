"use client";

/** Sound + vibration for when the page itself is open. */
let ctx: AudioContext | null = null;

/** Browsers only allow sound after a tap, so we unlock audio on the first one. */
export function unlockAudioOnFirstTap() {
  const unlock = () => {
    try {
      ctx ??= new AudioContext();
      void ctx.resume();
    } catch {
      /* no audio support */
    }
  };
  window.addEventListener("pointerdown", unlock, { once: true, capture: true });
}

export function ring() {
  try {
    navigator.vibrate?.([300, 120, 300, 120, 300]);
  } catch {
    /* ignore */
  }
  if (!ctx) return;
  const gain = ctx.createGain();
  gain.gain.value = 0.2;
  gain.connect(ctx.destination);
  [0, 0.3, 0.6, 1.2, 1.5, 1.8].forEach((t) => {
    const osc = ctx!.createOscillator();
    osc.frequency.value = 880;
    osc.connect(gain);
    osc.start(ctx!.currentTime + t);
    osc.stop(ctx!.currentTime + t + 0.18);
  });
}
