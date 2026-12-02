export * from './peaks';
export * from './commands';
export * from './exporter';
export * from './engine';
export * from './dsp';

export type EffectModuleId = 'eq' | 'filter' | 'compressor' | 'delay' | 'reverb' | 'drive';

export interface TrackEffects {
  enabledEffects?: EffectModuleId[];
  bypassedEffects?: EffectModuleId[];
  eqLowDb: number;
  eqMidDb: number;
  eqHighDb: number;
  filterType?: 'lowpass' | 'highpass';
  filterHz: number;
  filterQ?: number;
  compressorThresholdDb: number;
  compressorRatio?: number;
  delayMix: number;
  delayTimeSec?: number;
  delayFeedback?: number;
  reverbMix: number;
  reverbDecaySec?: number;
  driveAmount?: number;
}

export interface TimelineClip {
  id: string;
  sampleId: string;
  title: string;
  startSec: number;
  offsetSec: number;
  durationSec: number;
  sourceDurationSec?: number;
  fadeInSec: number;
  fadeOutSec: number;
  loop: boolean;
  pitchSemitones: number;
  stretchRatio: number;
  peaks: number[];
}

export interface TrackChannel {
  id: string;
  name: string;
  gain: number;
  pan: number;
  muted: boolean;
  solo: boolean;
  accentHex?: string;
  effects: TrackEffects;
  clips: TimelineClip[];
}

export interface TransportSnapshot {
  isPlaying: boolean;
  playheadSec: number;
  bpm: number;
  loopEnabled: boolean;
  loopStartSec: number;
  loopEndSec: number;
  metronomeEnabled: boolean;
}

export function createDefaultEffects(): TrackEffects {
  return {
    enabledEffects: [],
    bypassedEffects: [],
    eqLowDb: 0,
    eqMidDb: 0,
    eqHighDb: 0,
    filterType: 'lowpass',
    filterHz: 20000,
    filterQ: 1.0,
    compressorThresholdDb: -18,
    compressorRatio: 4,
    delayMix: 0,
    delayTimeSec: 0.28,
    delayFeedback: 0.32,
    reverbMix: 0,
    reverbDecaySec: 1.6,
    driveAmount: 0
  };
}
