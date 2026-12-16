interface ToneNote {
  type: OscillatorType;
  freq: number;
  start: number;
  duration: number;
  peakGain: number;
}

function encodeWavDataUrl(notes: ToneNote[], sampleRate = 22050): string {
  const totalDuration = notes.reduce((max, n) => Math.max(max, n.start + n.duration), 0) + 0.03;
  const numSamples = Math.ceil(totalDuration * sampleRate);
  const buffer = new ArrayBuffer(44 + numSamples * 2);
  const view = new DataView(buffer);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + numSamples * 2, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM
  view.setUint16(20, 1, true); // Linear PCM
  view.setUint16(22, 1, true); // Mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, numSamples * 2, true);

  for (let i = 0; i < numSamples; i++) {
    const t = i / sampleRate;
    let sample = 0;
    for (const n of notes) {
      if (t >= n.start && t <= n.start + n.duration) {
        const localT = t - n.start;
        const attack = Math.min(1, localT / 0.012);
        const release = Math.max(0, 1 - localT / n.duration);
        const env = attack * Math.pow(release, 0.75);
        const phase = 2 * Math.PI * n.freq * localT;
        const wave =
          n.type === 'triangle'
            ? (2 / Math.PI) * Math.asin(Math.sin(phase))
            : Math.sin(phase);
        sample += wave * n.peakGain * env;
      }
    }
    const clamped = Math.max(-1, Math.min(1, sample));
    view.setInt16(44 + i * 2, Math.round(clamped * 32767), true);
  }

  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return `data:audio/wav;base64,${btoa(binary)}`;
}

const SUCCESS_NOTES: ToneNote[] = [
  { type: 'sine', freq: 587.33, start: 0, duration: 0.1, peakGain: 0.22 },
  { type: 'sine', freq: 880, start: 0.11, duration: 0.16, peakGain: 0.22 },
];

const RESERVATION_ALERT_NOTES: ToneNote[] = [
  { type: 'triangle', freq: 659.25, start: 0, duration: 0.09, peakGain: 0.24 },
  { type: 'triangle', freq: 880, start: 0.1, duration: 0.09, peakGain: 0.24 },
  { type: 'triangle', freq: 1046.5, start: 0.2, duration: 0.18, peakGain: 0.24 },
];

class SoundAlertService {
  private ctx: AudioContext | null = null;
  private successAudio: HTMLAudioElement | null = null;
  private alertAudio: HTMLAudioElement | null = null;
  private lastAlertAt = 0;

  constructor() {
    if (typeof window !== 'undefined' && typeof Audio !== 'undefined') {
      try {
        this.successAudio = new Audio(encodeWavDataUrl(SUCCESS_NOTES));
        this.successAudio.preload = 'auto';
        this.alertAudio = new Audio(encodeWavDataUrl(RESERVATION_ALERT_NOTES));
        this.alertAudio.preload = 'auto';
      } catch {
        // Fallback to WebAudio only
      }
    }
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx({ latencyHint: 'interactive' });
    }
    return this.ctx;
  }

  public unlock(): void {
    const ctx = this.ensureContext();
    if (ctx && ctx.state === 'suspended') {
      void ctx.resume();
    }
  }

  private playTone(
    ctx: AudioContext,
    options: {
      type: OscillatorType;
      freq: number;
      startOffset: number;
      duration: number;
      peakGain: number;
    },
  ): void {
    const start = ctx.currentTime + options.startOffset;
    const end = start + options.duration;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = options.type;
    osc.frequency.setValueAtTime(options.freq, start);

    gain.gain.setValueAtTime(0.001, start);
    gain.gain.exponentialRampToValueAtTime(
      options.peakGain,
      start + Math.min(0.02, options.duration * 0.25),
    );
    gain.gain.exponentialRampToValueAtTime(0.001, end);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(start);
    osc.stop(end + 0.03);
  }

  private playNotes(notes: ToneNote[]): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const schedule = () => {
      notes.forEach((n) => {
        this.playTone(ctx, {
          type: n.type,
          freq: n.freq,
          startOffset: n.start,
          duration: n.duration,
          peakGain: n.peakGain,
        });
      });
    };

    if (ctx.state === 'suspended') {
      void ctx.resume().then(schedule).catch(() => {});
    } else {
      schedule();
    }
  }

  private playPreloadedOrFallback(audio: HTMLAudioElement | null, notes: ToneNote[]): void {
    if (audio) {
      try {
        audio.pause();
        audio.currentTime = 0;
        const p = audio.play();
        if (p && typeof p.catch === 'function') {
          p.catch(() => {
            this.playNotes(notes);
          });
        }
        return;
      } catch {
        // Fallback below
      }
    }
    this.playNotes(notes);
  }

  public playSuccessChime(): void {
    this.playPreloadedOrFallback(this.successAudio, SUCCESS_NOTES);
  }

  public playReservationAlert(): void {
    const now = Date.now();
    if (now - this.lastAlertAt < 350) return;
    this.lastAlertAt = now;
    this.playPreloadedOrFallback(this.alertAudio, RESERVATION_ALERT_NOTES);
  }
}

export const soundAlert = new SoundAlertService();
