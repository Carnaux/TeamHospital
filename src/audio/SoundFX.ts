export class SoundFX {
  private ctx: AudioContext | null = null;
  private lastTickTime = 0;

  public unlock(): void {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
  }

  private playTone(
    freq: number,
    duration: number,
    type: OscillatorType = 'sine',
    gainPeak = 0.14,
    delay = 0,
    endFreq?: number
  ): void {
    this.unlock();
    if (!this.ctx) return;

    const now = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
    }

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(gainPeak, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(this.ctx.destination);

    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  public playGrab(): void {
    this.playTone(420, 0.08, 'triangle', 0.1, 0, 560);
  }

  public playRelease(): void {
    this.playTone(340, 0.08, 'triangle', 0.08, 0, 240);
  }

  public playMeasureTick(toolId: string, progress: number): void {
    const now = performance.now();
    if (now - this.lastTickTime < 260) return;
    this.lastTickTime = now;

    if (toolId === 'thermometer') {
      this.playTone(880 + progress * 220, 0.05, 'sine', 0.06);
    } else if (toolId === 'bp_cuff') {
      // Soft rhythmic cuff pump thump
      this.playTone(130, 0.09, 'sine', 0.12, 0, 85);
    } else if (toolId === 'heart_monitor') {
      this.playHeartbeat();
    }
  }

  public playHeartbeat(): void {
    // Classic "lub-dub" double thump
    this.playTone(95, 0.09, 'sine', 0.16, 0, 55);
    this.playTone(115, 0.08, 'sine', 0.12, 0.14, 65);
  }

  public playMeasureComplete(): void {
    this.playTone(784, 0.12, 'sine', 0.13, 0);
    this.playTone(1046.5, 0.22, 'sine', 0.14, 0.11);
  }

  public playAllVitalsComplete(): void {
    this.playTone(523.25, 0.14, 'triangle', 0.12, 0);
    this.playTone(659.25, 0.14, 'triangle', 0.12, 0.12);
    this.playTone(783.99, 0.16, 'triangle', 0.13, 0.24);
    this.playTone(1046.5, 0.35, 'triangle', 0.15, 0.36);
  }
}
