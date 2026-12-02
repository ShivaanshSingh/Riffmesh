import type { EffectModuleId, TrackChannel, TrackEffects } from './index';

export interface EffectCatalogEntry {
  id: EffectModuleId;
  name: string;
  shortLabel: string;
  description: string;
}

export const EFFECT_CATALOG: EffectCatalogEntry[] = [
  {
    id: 'eq',
    name: '3-Band EQ',
    shortLabel: 'EQ',
    description: 'Low shelf (120Hz), mid peak (1.2kHz), and high shelf (6.5kHz).'
  },
  {
    id: 'filter',
    name: 'Resonant Filter',
    shortLabel: 'FLT',
    description: 'Switchable lowpass / highpass filter with resonance.'
  },
  {
    id: 'compressor',
    name: 'Dynamics Compressor',
    shortLabel: 'CMP',
    description: 'Controls peaks with threshold and ratio shaping.'
  },
  {
    id: 'delay',
    name: 'Stereo Echo Delay',
    shortLabel: 'DLY',
    description: 'Time-adjustable delay send with smooth feedback.'
  },
  {
    id: 'reverb',
    name: 'Convolution Reverb',
    shortLabel: 'REV',
    description: 'Synthetic stereo room tail with adjustable decay.'
  },
  {
    id: 'drive',
    name: 'Tape Drive',
    shortLabel: 'DRV',
    description: 'Harmonic soft-clip saturation for warmth and punch.'
  }
];

export interface ResolvedTrackEffects {
  eqLowDb: number;
  eqMidDb: number;
  eqHighDb: number;
  filterType: 'lowpass' | 'highpass';
  filterHz: number;
  filterQ: number;
  compressorThresholdDb: number;
  compressorRatio: number;
  delayMix: number;
  delayTimeSec: number;
  delayFeedback: number;
  reverbMix: number;
  reverbDecaySec: number;
  driveAmount: number;
}

export function getEnabledEffects(fx: TrackEffects): EffectModuleId[] {
  if (Array.isArray(fx.enabledEffects)) {
    return fx.enabledEffects;
  }
  const inferred: EffectModuleId[] = [];
  if (fx.eqLowDb !== 0 || fx.eqMidDb !== 0 || fx.eqHighDb !== 0) inferred.push('eq');
  if (fx.filterHz < 19900 || (fx.filterType && fx.filterType !== 'lowpass')) inferred.push('filter');
  if (fx.compressorThresholdDb < 0 && fx.compressorThresholdDb !== -18) inferred.push('compressor');
  if (fx.delayMix > 0) inferred.push('delay');
  if (fx.reverbMix > 0) inferred.push('reverb');
  if ((fx.driveAmount ?? 0) > 0) inferred.push('drive');
  return inferred;
}

export function isEffectActive(fx: TrackEffects, id: EffectModuleId): boolean {
  const enabled = getEnabledEffects(fx);
  if (!enabled.includes(id)) return false;
  return !(fx.bypassedEffects ?? []).includes(id);
}

function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n));
}

export function resolveEffectiveTrackEffects(fx: TrackEffects): ResolvedTrackEffects {
  const eqActive = isEffectActive(fx, 'eq');
  const filterActive = isEffectActive(fx, 'filter');
  const compActive = isEffectActive(fx, 'compressor');
  const delayActive = isEffectActive(fx, 'delay');
  const reverbActive = isEffectActive(fx, 'reverb');
  const driveActive = isEffectActive(fx, 'drive');

  return {
    eqLowDb: eqActive ? clamp(fx.eqLowDb, -12, 12) : 0,
    eqMidDb: eqActive ? clamp(fx.eqMidDb, -12, 12) : 0,
    eqHighDb: eqActive ? clamp(fx.eqHighDb, -12, 12) : 0,
    filterType: filterActive ? (fx.filterType ?? 'lowpass') : 'lowpass',
    filterHz: filterActive ? clamp(fx.filterHz, 80, 20000) : 20000,
    filterQ: filterActive ? clamp(fx.filterQ ?? 1.0, 0.5, 12) : 0.707,
    compressorThresholdDb: compActive ? clamp(fx.compressorThresholdDb, -48, 0) : 0,
    compressorRatio: compActive ? clamp(fx.compressorRatio ?? 4, 1, 16) : 1,
    delayMix: delayActive ? clamp(fx.delayMix, 0, 1) : 0,
    delayTimeSec: clamp(fx.delayTimeSec ?? 0.28, 0.04, 1.0),
    delayFeedback: delayActive ? clamp(fx.delayFeedback ?? 0.32, 0, 0.78) : 0,
    reverbMix: reverbActive ? clamp(fx.reverbMix, 0, 1) : 0,
    reverbDecaySec: clamp(fx.reverbDecaySec ?? 1.6, 0.3, 4.0),
    driveAmount: driveActive ? clamp(fx.driveAmount ?? 0, 0, 1) : 0
  };
}

const saturationCurveCache = new Map<number, Float32Array<ArrayBuffer>>();

export function makeSaturationCurve(amount: number): Float32Array<ArrayBuffer> {
  const clamped = clamp(amount, 0, 1);
  const key = clamped <= 0.001 ? 0 : Math.round(clamped * 100);
  const existing = saturationCurveCache.get(key);
  if (existing) return existing;

  const samples = 512;
  const curve = new Float32Array(new ArrayBuffer(samples * 4));

  if (key === 0) {
    for (let i = 0; i < samples; i++) {
      curve[i] = (i * 2) / (samples - 1) - 1;
    }
    saturationCurveCache.set(key, curve);
    return curve;
  }

  const drive = 1 + clamped * 12;
  const norm = Math.tanh(drive);
  for (let i = 0; i < samples; i++) {
    const x = (i * 2) / (samples - 1) - 1;
    curve[i] = Math.tanh(drive * x) / norm;
  }
  saturationCurveCache.set(key, curve);
  return curve;
}

export function createSyntheticReverbImpulse(
  ctx: BaseAudioContext,
  durationSec = 1.6
): AudioBuffer {
  const safeDur = clamp(durationSec, 0.3, 4.0);
  const len = Math.max(256, Math.floor(ctx.sampleRate * safeDur));
  const buf = ctx.createBuffer(2, len, ctx.sampleRate);
  const preAttackSamples = Math.min(len, Math.floor(ctx.sampleRate * 0.012));

  for (let ch = 0; ch < 2; ch++) {
    const data = buf.getChannelData(ch);
    let seed = 1337 + ch * 7919;
    for (let i = 0; i < len; i++) {
      // Deterministic LCG noise so offline exports and live playback are repeatable
      seed = (seed * 1664525 + 1013904223) >>> 0;
      const white = (seed / 0xffffffff) * 2 - 1;
      const attack = i < preAttackSamples ? i / Math.max(1, preAttackSamples) : 1;
      const decay = Math.pow(1 - i / len, 2.5);
      data[i] = white * attack * decay;
    }
  }
  return buf;
}

export interface TrackDspGraph {
  destination: AudioNode;
  input: GainNode;
  eqLow: BiquadFilterNode;
  eqMid: BiquadFilterNode;
  eqHigh: BiquadFilterNode;
  filter: BiquadFilterNode;
  drive: WaveShaperNode | null;
  driveTrim: GainNode;
  comp: DynamicsCompressorNode;
  pan: StereoPannerNode;
  trackGain: GainNode;
  delayNode: DelayNode | null;
  delayFeedback: GainNode | null;
  delayWet: GainNode | null;
  reverbConvolver: ConvolverNode | null;
  reverbWet: GainNode | null;
  lastImpulseKey: string;
  lastDriveKey: number;
  driveWired: boolean;
  delayWired: boolean;
  reverbWired: boolean;
}

export function createTrackDspGraph(
  ctx: BaseAudioContext,
  track: TrackChannel,
  destination: AudioNode,
  getImpulse: (decaySec: number) => AudioBuffer,
  anySolo: boolean
): TrackDspGraph {
  const input = ctx.createGain();
  const eqLow = ctx.createBiquadFilter();
  eqLow.type = 'lowshelf';
  eqLow.frequency.value = 120;

  const eqMid = ctx.createBiquadFilter();
  eqMid.type = 'peaking';
  eqMid.frequency.value = 1200;
  eqMid.Q.value = 1.0;

  const eqHigh = ctx.createBiquadFilter();
  eqHigh.type = 'highshelf';
  eqHigh.frequency.value = 6500;

  const filter = ctx.createBiquadFilter();
  const driveTrim = ctx.createGain();
  const comp = ctx.createDynamicsCompressor();
  const pan = ctx.createStereoPanner();
  const trackGain = ctx.createGain();

  // Lightweight core path: optional Drive / Delay / Reverb attach lazily only when enabled & non-zero
  input.connect(eqLow);
  eqLow.connect(eqMid);
  eqMid.connect(eqHigh);
  eqHigh.connect(filter);
  filter.connect(driveTrim);
  driveTrim.connect(comp);
  comp.connect(pan);
  pan.connect(trackGain);
  trackGain.connect(destination);

  const graph: TrackDspGraph = {
    destination,
    input,
    eqLow,
    eqMid,
    eqHigh,
    filter,
    drive: null,
    driveTrim,
    comp,
    pan,
    trackGain,
    delayNode: null,
    delayFeedback: null,
    delayWet: null,
    reverbConvolver: null,
    reverbWet: null,
    lastImpulseKey: '',
    lastDriveKey: -1,
    driveWired: false,
    delayWired: false,
    reverbWired: false
  };

  applyTrackDspParams(ctx, graph, track, getImpulse, anySolo, true);
  return graph;
}

export function disconnectTrackDspGraph(graph: TrackDspGraph): void {
  try {
    graph.input.disconnect();
    graph.eqLow.disconnect();
    graph.eqMid.disconnect();
    graph.eqHigh.disconnect();
    graph.filter.disconnect();
    graph.drive?.disconnect();
    graph.driveTrim.disconnect();
    graph.comp.disconnect();
    graph.pan.disconnect();
    graph.trackGain.disconnect();
    graph.delayNode?.disconnect();
    graph.delayFeedback?.disconnect();
    graph.delayWet?.disconnect();
    graph.reverbConvolver?.disconnect();
    graph.reverbWet?.disconnect();
  } catch {
    // ignore already disconnected nodes
  }
}

export function applyTrackDspParams(
  ctx: BaseAudioContext,
  graph: TrackDspGraph,
  track: TrackChannel,
  getImpulse: (decaySec: number) => AudioBuffer,
  anySolo: boolean,
  immediate = false
): void {
  const fx = resolveEffectiveTrackEffects(track.effects);
  const now = ctx.currentTime;
  const setParam = (param: AudioParam, value: number) => {
    if (immediate) {
      param.setValueAtTime(value, now);
    } else {
      param.setTargetAtTime(value, now, 0.015);
    }
  };

  const audible = !track.muted && (!anySolo || track.solo);
  setParam(graph.trackGain.gain, audible ? clamp(track.gain, 0, 1.5) : 0);
  setParam(graph.pan.pan, clamp(track.pan, -1, 1));

  setParam(graph.eqLow.gain, fx.eqLowDb);
  setParam(graph.eqMid.gain, fx.eqMidDb);
  setParam(graph.eqHigh.gain, fx.eqHighDb);

  if (graph.filter.type !== fx.filterType) {
    graph.filter.type = fx.filterType;
  }
  setParam(graph.filter.frequency, fx.filterHz);
  setParam(graph.filter.Q, fx.filterQ);

  // Lazy Drive wiring (zero oversampling overhead when clean)
  const needsDrive = fx.driveAmount > 0.005;
  if (needsDrive) {
    if (!graph.drive) {
      graph.drive = ctx.createWaveShaper();
      graph.drive.oversample = 'none';
    }
    const driveKey = Math.round(fx.driveAmount * 100);
    if (graph.lastDriveKey !== driveKey) {
      graph.drive.curve = makeSaturationCurve(fx.driveAmount);
      graph.lastDriveKey = driveKey;
    }
    if (!graph.driveWired) {
      graph.filter.disconnect();
      graph.filter.connect(graph.drive);
      graph.drive.connect(graph.driveTrim);
      graph.driveWired = true;
    }
    setParam(graph.driveTrim.gain, 1 - fx.driveAmount * 0.3);
  } else {
    if (graph.driveWired) {
      graph.filter.disconnect();
      graph.drive?.disconnect();
      graph.filter.connect(graph.driveTrim);
      graph.driveWired = false;
    }
    setParam(graph.driveTrim.gain, 1);
  }

  setParam(graph.comp.threshold, fx.compressorThresholdDb);
  setParam(graph.comp.ratio, fx.compressorRatio);

  // Lazy Delay send wiring
  const needsDelay = fx.delayMix > 0.005;
  if (needsDelay) {
    if (!graph.delayNode || !graph.delayFeedback || !graph.delayWet) {
      graph.delayNode = ctx.createDelay(1.5);
      graph.delayFeedback = ctx.createGain();
      graph.delayWet = ctx.createGain();
    }
    if (!graph.delayWired) {
      graph.trackGain.connect(graph.delayNode);
      graph.delayNode.connect(graph.delayFeedback);
      graph.delayFeedback.connect(graph.delayNode);
      graph.delayNode.connect(graph.delayWet);
      graph.delayWet.connect(graph.destination);
      graph.delayWired = true;
    }
    setParam(graph.delayNode.delayTime, fx.delayTimeSec);
    setParam(graph.delayFeedback.gain, fx.delayFeedback);
    setParam(graph.delayWet.gain, fx.delayMix * 0.45);
  } else if (graph.delayWired && graph.delayNode && graph.delayFeedback && graph.delayWet) {
    graph.trackGain.disconnect(graph.delayNode);
    graph.delayNode.disconnect();
    graph.delayFeedback.disconnect();
    graph.delayWet.disconnect();
    graph.delayWired = false;
  }

  // Lazy Reverb send wiring (avoids idle Convolver FFT CPU completely when reverb is off)
  const needsReverb = fx.reverbMix > 0.005;
  if (needsReverb) {
    if (!graph.reverbConvolver || !graph.reverbWet) {
      graph.reverbConvolver = ctx.createConvolver();
      graph.reverbWet = ctx.createGain();
    }
    const impulseKey = fx.reverbDecaySec.toFixed(1);
    if (graph.lastImpulseKey !== impulseKey) {
      graph.reverbConvolver.buffer = getImpulse(fx.reverbDecaySec);
      graph.lastImpulseKey = impulseKey;
    }
    if (!graph.reverbWired) {
      graph.trackGain.connect(graph.reverbConvolver);
      graph.reverbConvolver.connect(graph.reverbWet);
      graph.reverbWet.connect(graph.destination);
      graph.reverbWired = true;
    }
    setParam(graph.reverbWet.gain, fx.reverbMix * 0.55);
  } else if (graph.reverbWired && graph.reverbConvolver && graph.reverbWet) {
    graph.trackGain.disconnect(graph.reverbConvolver);
    graph.reverbConvolver.disconnect();
    graph.reverbWet.disconnect();
    graph.reverbWired = false;
  }
}
