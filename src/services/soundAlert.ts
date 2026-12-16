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
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  public unlock(): void {
    this.ensureContext();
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
    const ctx = this.ensureContext();
    if (!ctx) return;

    const notes = [
      { freq: 587.33, start: 0, duration: 0.1 },
      { freq: 880, start: 0.11, duration: 0.16 },
    ];

    notes.forEach((n) => {
      this.playTone(ctx, {
        type: 'sine',
        freq: n.freq,
        startOffset: n.start,
        duration: n.duration,
        peakGain: 0.14,
      });
    });
  }

  public playReservationAlert(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const notes = [
      { freq: 659.25, start: 0, duration: 0.09 },
      { freq: 880, start: 0.1, duration: 0.09 },
      { freq: 1046.5, start: 0.2, duration: 0.18 },
    ];

    notes.forEach((n) => {
      this.playTone(ctx, {
        type: 'triangle',
        freq: n.freq,
        startOffset: n.start,
        duration: n.duration,
        peakGain: 0.15,
      });
    });
  }
}

export const soundAlert = new SoundAlertService();
