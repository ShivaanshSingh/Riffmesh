/**
 * Computes normalized waveform peak bins (0..100) from mono PCM channel samples
 * using fractional window boundaries so the full buffer length is represented accurately.
 */
export function computeWaveformPeaks(
  channelData: Float32Array,
  bins = 360
): number[] {
  if (channelData.length === 0 || bins <= 0) {
    return Array.from({ length: Math.max(1, bins) }, () => 0);
  }

  return computeMultiChannelWaveformPeaks([channelData], bins);
}

/**
 * Computes normalized waveform peak bins (0..100) across all channels of an AudioBuffer.
 */
export function computeMultiChannelWaveformPeaks(
  channels: Float32Array[],
  bins = 360
): number[] {
  const length = channels[0]?.length ?? 0;
  if (length === 0 || bins <= 0) {
    return Array.from({ length: Math.max(1, bins) }, () => 0);
  }

  const peaks: number[] = [];
  let globalMax = 0.0001;

  for (let i = 0; i < bins; i++) {
    const start = Math.floor((i * length) / bins);
    const end = Math.max(start + 1, Math.floor(((i + 1) * length) / bins));
    const clampedEnd = Math.min(length, end);
    let maxAmp = 0;

    for (let ch = 0; ch < channels.length; ch++) {
      const data = channels[ch];
      for (let j = start; j < clampedEnd; j++) {
        const abs = Math.abs(data[j]);
        if (abs > maxAmp) maxAmp = abs;
      }
    }

    if (maxAmp > globalMax) globalMax = maxAmp;
    peaks.push(maxAmp);
  }

  return peaks.map((v) => {
    const ratio = v / globalMax;
    if (ratio < 0.005) return 0;
    return Math.min(100, Math.round(ratio * 100));
  });
}

export function computeBufferWaveformPeaks(
  buffer: AudioBuffer,
  bins = 360
): number[] {
  const channels: Float32Array[] = [];
  for (let ch = 0; ch < buffer.numberOfChannels; ch++) {
    channels.push(buffer.getChannelData(ch));
  }
  return computeMultiChannelWaveformPeaks(channels, bins);
}

/**
 * Generates a compact normalized frequency/energy spectrogram matrix (cols x rows, 0..1)
 * using zero-crossing + band energy estimation for lightweight display without blocking.
 */
export function computeSpectrogramMatrix(
  channelData: Float32Array,
  cols = 48,
  rows = 16
): number[][] {
  if (channelData.length === 0) {
    return Array.from({ length: cols }, () => Array.from({ length: rows }, () => 0.1));
  }

  const segLen = Math.max(64, Math.floor(channelData.length / cols));
  const matrix: number[][] = [];

  for (let c = 0; c < cols; c++) {
    const start = c * segLen;
    const end = Math.min(channelData.length, start + segLen);
    let rms = 0;
    let crossings = 0;
    let prev = channelData[start] ?? 0;

    for (let i = start; i < end; i++) {
      const cur = channelData[i];
      rms += cur * cur;
      if ((prev >= 0 && cur < 0) || (prev < 0 && cur >= 0)) crossings++;
      prev = cur;
    }

    const energy = Math.min(1, Math.sqrt(rms / Math.max(1, end - start)) * 2.5);
    const centroid = Math.min(1, crossings / Math.max(1, (end - start) * 0.25));

    const colBins: number[] = [];
    for (let r = 0; r < rows; r++) {
      const normRow = r / (rows - 1);
      const dist = Math.abs(normRow - centroid);
      const val = Math.max(0.05, Math.min(1, energy * Math.exp(-dist * 3.8)));
      colBins.push(val);
    }
    matrix.push(colBins);
  }

  return matrix;
}

/**
 * Deterministic lightweight envelope for unbuffered remote samples before lazy audio fetch.
 */
export function generateSeedPeaks(seed: string, bins = 40): number[] {
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }

  const peaks: number[] = [];
  for (let i = 0; i < bins; i++) {
    hash ^= hash << 13;
    hash ^= hash >>> 17;
    hash ^= hash << 5;
    const val = ((hash >>> 0) % 78) + 16;
    peaks.push(val);
  }
  return peaks;
}
