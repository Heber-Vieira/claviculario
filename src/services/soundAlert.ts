class SoundAlertService {
  private ctx: AudioContext | null = null;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    return this.ctx;
  }

  public unlock(): void {
    const ctx = this.ensureContext();
    if (ctx && ctx.state === 'suspended') {
      void ctx.resume();
    }
  }

  private playNotes(
    notes: {
      type: OscillatorType;
      freq: number;
      start: number;
      duration: number;
      peakGain: number;
    }[],
  ): void {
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

  private playTone(
    ctx: AudioContext,
    options: {
      type: OscillatorType;
      freq: number;
      endFreq?: number;
      startOffset: number;
      duration: number;
      peakGain: number;
    },
  ): void {
    const now = ctx.currentTime;
    const start = now + options.startOffset;
    const end = start + options.duration;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = options.type;
    osc.frequency.setValueAtTime(options.freq, start);
    if (options.endFreq && options.endFreq !== options.freq) {
      osc.frequency.linearRampToValueAtTime(options.endFreq, end);
    }

    gain.gain.setValueAtTime(0.001, start);
    gain.gain.exponentialRampToValueAtTime(
      options.peakGain,
      start + Math.min(0.025, options.duration * 0.25),
    );
    gain.gain.exponentialRampToValueAtTime(0.001, end);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(start);
    osc.stop(end + 0.03);
  }

  public playSuccessChime(): void {
    this.playNotes([
      { type: 'sine', freq: 587.33, start: 0, duration: 0.1, peakGain: 0.14 },
      { type: 'sine', freq: 880, start: 0.11, duration: 0.16, peakGain: 0.14 },
    ]);
  }

  public playReservationAlert(): void {
    this.playNotes([
      { type: 'triangle', freq: 659.25, start: 0, duration: 0.09, peakGain: 0.15 },
      { type: 'triangle', freq: 880, start: 0.1, duration: 0.09, peakGain: 0.15 },
      { type: 'triangle', freq: 1046.5, start: 0.2, duration: 0.18, peakGain: 0.15 },
    ]);
  }
}

export const soundAlert = new SoundAlertService();
