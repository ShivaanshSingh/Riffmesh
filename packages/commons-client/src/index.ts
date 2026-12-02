export * from './commonsApi';
export * from './curatedSamples';

export type OpenLicenseCode = 'CC0' | 'CC-BY-4.0' | 'CC-BY-SA-4.0' | 'PD';

export type SampleType =
  | 'sfx'
  | 'loop'
  | 'one-shot'
  | 'instrument'
  | 'ambience'
  | 'speech'
  | 'music';

export interface RiffmeshSample {
  id: string;
  title: string;
  description?: string;
  source: 'commons' | 'riffmesh';
  commonsPageId?: number;
  sourceUrl: string;
  audioUrl: string;
  previewUrl?: string;
  authorName: string;
  authorUrl?: string;
  license: OpenLicenseCode;
  attributionRequired: boolean;
  attributionText: string;
  type: SampleType;
  mimeType: string;
  durationSec: number;
  bpm?: number | null;
  musicalKey?: string | null;
  tags: string[];
  peaks?: number[];
}

export const ALLOWED_OPEN_LICENSES: ReadonlySet<OpenLicenseCode> = new Set([
  'CC0',
  'CC-BY-4.0',
  'CC-BY-SA-4.0',
  'PD'
]);

export function buildAttributionLine(sample: {
  title: string;
  authorName: string;
  license: OpenLicenseCode;
  sourceUrl: string;
}): string {
  return `"${sample.title}" by ${sample.authorName} (${sample.license}) — ${sample.sourceUrl}`;
}
