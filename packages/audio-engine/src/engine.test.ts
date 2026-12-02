import { describe, expect, it } from 'vitest';
import { CommandHistory } from './commands';
import {
  getEnabledEffects,
  isEffectActive,
  makeSaturationCurve,
  resolveEffectiveTrackEffects
} from './dsp';
import {
  buildAttributionDocument,
  deriveCompositionLicense,
  encodeWav16Bit
} from './exporter';
import { createDefaultEffects } from './index';
import {
  computeMultiChannelWaveformPeaks,
  computeWaveformPeaks,
  generateSeedPeaks
} from './peaks';

describe('@riffmesh/audio-engine', () => {
  it('computes normalized waveform peaks from PCM samples accurately including silence', () => {
    const pcm = new Float32Array([0, 0, -0.5, 1.0, -0.25, 0.1, 0, 0]);
    const peaks = computeWaveformPeaks(pcm, 4);
    expect(peaks).toHaveLength(4);
    expect(peaks[0]).toBe(0);
    expect(peaks[1]).toBe(100);
    expect(peaks[2]).toBe(25);
    expect(peaks[3]).toBe(0);

    const chL = new Float32Array([0.2, 0.2, 0.2, 0.2]);
    const chR = new Float32Array([0.1, 1.0, 0.1, 0.1]);
    const stereoPeaks = computeMultiChannelWaveformPeaks([chL, chR], 2);
    expect(stereoPeaks).toEqual([100, 20]);

    expect(generateSeedPeaks('sample-1', 16)).toHaveLength(16);
  });

  it('supports command-pattern undo/redo history', () => {
    let val = 0;
    const history = new CommandHistory();
    history.execute({
      label: 'Move clip',
      redo: () => (val += 4),
      undo: () => (val -= 4)
    });
    expect(val).toBe(4);
    expect(history.canUndo).toBe(true);
    history.undo();
    expect(val).toBe(0);
    expect(history.canRedo).toBe(true);
    history.redo();
    expect(val).toBe(4);
  });

  it('derives strictest open license and warns on CC-BY-SA propagation', () => {
    expect(deriveCompositionLicense(['CC0', 'PD'])).toEqual({
      derivedLicense: 'CC0',
      hasShareAlikeWarning: false
    });
    expect(deriveCompositionLicense(['CC0', 'CC-BY-4.0'])).toEqual({
      derivedLicense: 'CC-BY-4.0',
      hasShareAlikeWarning: false
    });
    expect(deriveCompositionLicense(['CC-BY-4.0', 'CC-BY-SA-4.0'])).toEqual({
      derivedLicense: 'CC-BY-SA-4.0',
      hasShareAlikeWarning: true
    });
  });

  it('generates ATTRIBUTION.txt and valid RIFF WAVE header', () => {
    const txt = buildAttributionDocument('Ocean Sketch', [
      {
        id: '1',
        title: 'Wave Loop',
        authorName: 'Shivaansh',
        license: 'CC-BY-SA-4.0',
        sourceUrl: 'https://commons.wikimedia.org/?curid=1'
      }
    ]);
    expect(txt).toContain('Derived Export License: CC-BY-SA-4.0');
    expect(txt).toContain('Wave Loop');

    const wav = encodeWav16Bit([new Float32Array([0, 0.5, -0.5, 0])], 48000);
    expect(String.fromCharCode(...wav.slice(0, 4))).toBe('RIFF');
    expect(String.fromCharCode(...wav.slice(8, 12))).toBe('WAVE');
    expect(wav.byteLength).toBe(44 + 8);
  });

  it('resolves modular FX chains with bypass and saturation curve shaping', () => {
    const fx = {
      ...createDefaultEffects(),
      enabledEffects: ['eq', 'delay', 'drive'] as ('eq' | 'delay' | 'drive')[],
      bypassedEffects: ['delay'] as ('eq' | 'delay' | 'drive')[],
      eqLowDb: 6,
      delayMix: 0.4,
      driveAmount: 0.6
    };

    expect(getEnabledEffects(fx)).toEqual(['eq', 'delay', 'drive']);
    expect(isEffectActive(fx, 'eq')).toBe(true);
    expect(isEffectActive(fx, 'delay')).toBe(false);

    const resolved = resolveEffectiveTrackEffects(fx);
    expect(resolved.eqLowDb).toBe(6);
    expect(resolved.delayMix).toBe(0);
    expect(resolved.delayFeedback).toBe(0);
    expect(resolved.driveAmount).toBe(0.6);

    const cleanCurve = makeSaturationCurve(0);
    const drivenCurve = makeSaturationCurve(0.8);
    expect(cleanCurve[0]).toBeCloseTo(-1, 3);
    expect(Math.abs(drivenCurve[Math.floor(drivenCurve.length * 0.75)])).toBeGreaterThan(0.55);
  });
});
