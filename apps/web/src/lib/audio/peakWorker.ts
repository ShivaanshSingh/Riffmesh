import { computeSpectrogramMatrix, computeWaveformPeaks } from '@riffmesh/audio-engine';

export interface PeakWorkerRequest {
  id: string;
  samples: Float32Array;
  bins?: number;
}

export interface PeakWorkerResponse {
  id: string;
  peaks: number[];
  spectrogram: number[][];
}

self.onmessage = (event: MessageEvent<PeakWorkerRequest>) => {
  const { id, samples, bins = 96 } = event.data;
  const peaks = computeWaveformPeaks(samples, bins);
  const spectrogram = computeSpectrogramMatrix(samples, 48, 16);
  const reply: PeakWorkerResponse = { id, peaks, spectrogram };
  self.postMessage(reply);
};
