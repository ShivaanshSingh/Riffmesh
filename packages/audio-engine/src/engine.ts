import type { TrackChannel, TransportSnapshot } from './index';
import {
  applyTrackDspParams,
  createSyntheticReverbImpulse,
  createTrackDspGraph,
  disconnectTrackDspGraph,
  type TrackDspGraph
} from './dsp';

export interface MeterReading {
  peakL: number;
  peakR: number;
}

export class RiffmeshAudioEngine {
  private ctx: AudioContext | null = null;
  private workletNode: AudioWorkletNode | null = null;
  private masterGain: GainNode | null = null;
  private masterLimiter: DynamicsCompressorNode | null = null;
  private sampleBuffers = new Map<string, AudioBuffer>();
  private impulseCache = new Map<string, AudioBuffer>();
  private activeTrackGraphs = new Map<string, TrackDspGraph>();
  private activeSources: AudioBufferSourceNode[] = [];
  private rafId: number | null = null;
  private startPerfMs = 0;
  private startPlayheadSec = 0;
  private lastMetronomeBeat = -1;

  private transport: TransportSnapshot = {
    isPlaying: false,
    playheadSec: 0,
    bpm: 120,
    loopEnabled: false,
    loopStartSec: 0,
    loopEndSec: 8,
    metronomeEnabled: false
  };

  private meter: MeterReading = { peakL: 0, peakR: 0 };
  private onTick?: (snapshot: TransportSnapshot, meter: MeterReading) => void;

  constructor(onTick?: (snapshot: TransportSnapshot, meter: MeterReading) => void) {
    this.onTick = onTick;
  }

  get snapshot(): TransportSnapshot {
    return { ...this.transport };
  }

  async ensureReady(): Promise<AudioContext> {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx({ latencyHint: 'playback' });
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0.85;

      // Protective master safety limiter prevents digital clipping / crackling on EQ boosts
      this.masterLimiter = this.ctx.createDynamicsCompressor();
      this.masterLimiter.threshold.value = -2.0;
      this.masterLimiter.knee.value = 6.0;
      this.masterLimiter.ratio.value = 12.0;
      this.masterLimiter.attack.value = 0.003;
      this.masterLimiter.release.value = 0.08;
      this.masterGain.connect(this.masterLimiter);

      try {
        await this.ctx.audioWorklet.addModule('/worklets/mixer-processor.js');
        this.workletNode = new AudioWorkletNode(this.ctx, 'riffmesh-mixer', {
          numberOfInputs: 1,
          numberOfOutputs: 1,
          outputChannelCount: [2]
        });
        this.workletNode.port.onmessage = (ev: MessageEvent<MeterReading>) => {
          this.meter = ev.data;
        };
        this.masterLimiter.connect(this.workletNode);
        this.workletNode.connect(this.ctx.destination);
      } catch {
        this.masterLimiter.connect(this.ctx.destination);
      }
    }
    if (this.ctx.state === 'suspended') {
      await this.ctx.resume();
    }
    return this.ctx;
  }

  getBuffer(sampleId: string): AudioBuffer | undefined {
    return this.sampleBuffers.get(sampleId);
  }

  getAllBuffers(): Map<string, AudioBuffer> {
    return this.sampleBuffers;
  }

  async loadSampleBuffer(
    sampleId: string,
    audioUrl: string,
    fallbackFreq = 220
  ): Promise<AudioBuffer> {
    const cached = this.sampleBuffers.get(sampleId);
    if (cached) return cached;

    const ctx = await this.ensureReady();
    if (audioUrl) {
      try {
        const res = await fetch(audioUrl);
        if (res.ok) {
          const arr = await res.arrayBuffer();
          const decoded = await ctx.decodeAudioData(arr);
          this.sampleBuffers.set(sampleId, decoded);
          return decoded;
        }
      } catch {
        // fall through to clean synth buffer
      }
    }

    // Fallback harmonic buffer when remote CORS/offline blocks raw bytes
    const dur = 4;
    const buf = ctx.createBuffer(2, ctx.sampleRate * dur, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = buf.getChannelData(ch);
      for (let i = 0; i < data.length; i++) {
        const t = i / ctx.sampleRate;
        const env = Math.exp(-t * 0.85) * Math.min(1, t * 25);
        data[i] =
          (Math.sin(2 * Math.PI * fallbackFreq * t) * 0.4 +
            Math.sin(2 * Math.PI * fallbackFreq * 1.5 * t) * 0.25) *
          env *
          0.5;
      }
    }
    this.sampleBuffers.set(sampleId, buf);
    return buf;
  }

  async decodeLocalFile(sampleId: string, file: File): Promise<AudioBuffer> {
    const ctx = await this.ensureReady();
    const buf = await ctx.decodeAudioData(await file.arrayBuffer());
    this.sampleBuffers.set(sampleId, buf);
    return buf;
  }

  setBpm(bpm: number): void {
    this.transport.bpm = Math.max(40, Math.min(240, bpm));
    this.onTick?.(this.snapshot, this.meter);
  }

  setLoop(enabled: boolean, startSec?: number, endSec?: number): void {
    this.transport.loopEnabled = enabled;
    if (startSec !== undefined) this.transport.loopStartSec = Math.max(0, startSec);
    if (endSec !== undefined) this.transport.loopEndSec = Math.max(this.transport.loopStartSec + 1, endSec);
    this.onTick?.(this.snapshot, this.meter);
  }

  setMetronome(enabled: boolean): void {
    this.transport.metronomeEnabled = enabled;
    this.onTick?.(this.snapshot, this.meter);
  }

  seek(sec: number, tracks?: TrackChannel[]): void {
    const wasPlaying = this.transport.isPlaying;
    this.stopSources();
    this.transport.playheadSec = Math.max(0, sec);
    if (wasPlaying && tracks) {
      void this.play(tracks);
    } else {
      this.onTick?.(this.snapshot, this.meter);
    }
  }

  private getOrCreateImpulse(ctx: BaseAudioContext, decaySec: number): AudioBuffer {
    const key = `${ctx.sampleRate}_${decaySec.toFixed(1)}`;
    const existing = this.impulseCache.get(key);
    if (existing) return existing;
    const created = createSyntheticReverbImpulse(ctx, decaySec);
    this.impulseCache.set(key, created);
    return created;
  }

  updateLiveTracks(tracks: TrackChannel[]): void {
    if (!this.transport.isPlaying || !this.ctx) return;
    const anySolo = tracks.some((t) => t.solo);
    for (const track of tracks) {
      const graph = this.activeTrackGraphs.get(track.id);
      if (!graph) continue;
      applyTrackDspParams(
        this.ctx,
        graph,
        track,
        (decaySec) => this.getOrCreateImpulse(this.ctx!, decaySec),
        anySolo,
        false
      );
    }
  }

  async play(tracks: TrackChannel[]): Promise<void> {
    const ctx = await this.ensureReady();
    this.stopSources();

    const anySolo = tracks.some((t) => t.solo);
    const playFrom = this.transport.playheadSec;
    const now = ctx.currentTime;

    for (const track of tracks) {
      const playableClips = track.clips.filter((clip) => {
        if (!this.sampleBuffers.has(clip.sampleId)) return false;
        return clip.startSec + clip.durationSec > playFrom;
      });
      if (playableClips.length === 0) continue;

      const graph = createTrackDspGraph(
        ctx,
        track,
        this.masterGain!,
        (decaySec) => this.getOrCreateImpulse(ctx, decaySec),
        anySolo
      );
      this.activeTrackGraphs.set(track.id, graph);

      for (const clip of playableClips) {
        const buf = this.sampleBuffers.get(clip.sampleId);
        if (!buf) continue;

        const src = ctx.createBufferSource();
        src.buffer = buf;
        src.loop = clip.loop;
        src.playbackRate.value =
          Math.max(0.5, Math.min(2, clip.stretchRatio)) *
          Math.pow(2, clip.pitchSemitones / 12);

        const clipGain = ctx.createGain();
        const delayFromNow = Math.max(0, clip.startSec - playFrom);
        const alreadyIntoClip = Math.max(0, playFrom - clip.startSec);
        const remaining = Math.max(0.01, clip.durationSec - alreadyIntoClip);
        const startAt = now + delayFromNow;
        const endAt = startAt + remaining;

        if (clip.fadeInSec > 0 && alreadyIntoClip < clip.fadeInSec) {
          const initialFade = alreadyIntoClip / clip.fadeInSec;
          clipGain.gain.setValueAtTime(Math.max(0.001, initialFade), startAt);
          clipGain.gain.linearRampToValueAtTime(1, startAt + (clip.fadeInSec - alreadyIntoClip));
        } else {
          clipGain.gain.setValueAtTime(1, startAt);
        }

        if (clip.fadeOutSec > 0 && remaining > 0.02) {
          const fadeOutStartRel = Math.max(0, clip.durationSec - clip.fadeOutSec - alreadyIntoClip);
          const fadeOutAt = startAt + fadeOutStartRel;
          clipGain.gain.setValueAtTime(1, fadeOutAt);
          clipGain.gain.linearRampToValueAtTime(0.001, endAt);
        }

        src.connect(clipGain);
        clipGain.connect(graph.input);
        src.start(startAt, Math.max(0, clip.offsetSec + alreadyIntoClip), remaining);
        this.activeSources.push(src);
      }
    }

    this.transport.isPlaying = true;
    this.startPerfMs = performance.now();
    this.startPlayheadSec = playFrom;
    this.lastMetronomeBeat = -1;

    const tick = () => {
      if (!this.transport.isPlaying) return;
      const elapsed = (performance.now() - this.startPerfMs) / 1000;
      let cur = this.startPlayheadSec + elapsed;

      if (this.transport.loopEnabled && cur >= this.transport.loopEndSec) {
        cur = this.transport.loopStartSec;
        this.transport.playheadSec = cur;
        void this.play(tracks);
        return;
      }

      this.transport.playheadSec = cur;

      if (this.transport.metronomeEnabled) {
        const beatIndex = Math.floor(cur * (this.transport.bpm / 60));
        if (beatIndex !== this.lastMetronomeBeat) {
          this.lastMetronomeBeat = beatIndex;
          this.triggerMetronomeClick(beatIndex % 4 === 0);
        }
      }

      this.onTick?.(this.snapshot, this.meter);
      this.rafId = requestAnimationFrame(tick);
    };

    this.rafId = requestAnimationFrame(tick);
  }

  pause(): void {
    this.stopSources();
    this.transport.isPlaying = false;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.meter = { peakL: 0, peakR: 0 };
    this.onTick?.(this.snapshot, this.meter);
  }

  stop(): void {
    this.pause();
    this.transport.playheadSec = 0;
    this.onTick?.(this.snapshot, this.meter);
  }

  private triggerMetronomeClick(downbeat: boolean): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.frequency.setValueAtTime(downbeat ? 1100 : 760, now);
    g.gain.setValueAtTime(0.12, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.04);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.045);
  }

  private stopSources(): void {
    for (const s of this.activeSources) {
      try {
        s.stop();
        s.disconnect();
      } catch {
        // ignore stopped sources
      }
    }
    this.activeSources = [];
    for (const graph of this.activeTrackGraphs.values()) {
      disconnectTrackDspGraph(graph);
    }
    this.activeTrackGraphs.clear();
  }
}
