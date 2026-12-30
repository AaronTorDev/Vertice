let audioCtx: AudioContext | null = null;
let soundEnabled = true;

export function setSoundEnabled(enabled: boolean): void {
  soundEnabled = enabled;
}

export function isSoundEnabled(): boolean {
  return soundEnabled;
}

function getContext(): AudioContext | null {
  if (!soundEnabled || typeof window === 'undefined') return null;
  if (!audioCtx) {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    audioCtx = new AudioCtx();
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function playTone(
  frequency: number,
  durationMs: number,
  type: OscillatorType = 'sine',
  gainPeak = 0.08,
  delayMs = 0
): void {
  const ctx = getContext();
  if (!ctx) return;

  const start = ctx.currentTime + delayMs / 1000;
  const end = start + durationMs / 1000;

  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(frequency, start);

  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(gainPeak, start + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, end);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(start);
  osc.stop(end + 0.02);
}

export function playSoundCue(
  cue: 'card' | 'rule' | 'colapso' | 'void' | 'eat' | 'win' | 'swap' | null
): void {
  if (!cue || !soundEnabled) return;
  switch (cue) {
    case 'card':
      playTone(320, 75, 'triangle', 0.07);
      playTone(420, 55, 'sine', 0.04, 25);
      break;
    case 'swap':
      playTone(260, 65, 'triangle', 0.06);
      playTone(380, 65, 'triangle', 0.06, 55);
      break;
    case 'rule':
      playTone(440, 110, 'sine', 0.07);
      playTone(660, 140, 'sine', 0.06, 65);
      break;
    case 'void':
      playTone(523.25, 130, 'triangle', 0.07);
      playTone(659.25, 150, 'triangle', 0.06, 70);
      playTone(783.99, 220, 'sine', 0.06, 140);
      break;
    case 'colapso':
      playTone(135, 180, 'sawtooth', 0.08);
      playTone(95, 240, 'triangle', 0.09, 60);
      break;
    case 'eat':
      playTone(280, 90, 'triangle', 0.06);
      playTone(210, 130, 'triangle', 0.06, 70);
      break;
    case 'win':
      playTone(523.25, 160, 'triangle', 0.08, 0);
      playTone(659.25, 160, 'triangle', 0.08, 110);
      playTone(783.99, 180, 'triangle', 0.08, 220);
      playTone(1046.5, 340, 'sine', 0.09, 340);
      break;
  }
}
