import type { OpenLicenseCode, RiffmeshSample, SampleType } from './index';

export const DEFAULT_COMMONS_ENDPOINT = 'https://commons.wikimedia.org/w/api.php';
export const DEFAULT_API_USER_AGENT =
  'Riffmesh/1.0 (https://riffmesh.org; contact@riffmesh.org)';

export interface CommonsSearchOptions {
  query?: string;
  category?: string;
  continueToken?: string | null;
  limit?: number;
  endpoint?: string;
  userAgent?: string;
}

export interface CommonsSearchResult {
  samples: RiffmeshSample[];
  continueToken: string | null;
  source: 'commons-live' | 'fallback';
}

export const COMMONS_AUDIO_CATEGORIES = [
  { id: 'all', label: 'All Audio', category: '' },
  { id: 'sfx', label: 'Sound Effects', category: 'Sound effects' },
  { id: 'instruments', label: 'Instruments', category: 'Musical instrument samples' },
  { id: 'field', label: 'Field Recordings', category: 'Field recordings' },
  { id: 'nature', label: 'Nature & Ambience', category: 'Nature sounds' },
  { id: 'music', label: 'Open Music', category: 'Creative Commons music' }
] as const;

interface CommonsExtMetadataField {
  value?: string;
}

interface CommonsImageInfo {
  url?: string;
  mime?: string;
  size?: number;
  duration?: number;
  mediatype?: string;
  timestamp?: string;
  extmetadata?: Record<string, CommonsExtMetadataField>;
}

interface CommonsPage {
  pageid: number;
  title: string;
  imageinfo?: CommonsImageInfo[];
}

interface CommonsApiResponse {
  continue?: {
    gsroffset?: number;
    gcmcontinue?: string;
    continue?: string;
  };
  query?: {
    pages?: CommonsPage[];
  };
}

const responseCache = new Map<string, { expiresAt: number; data: CommonsSearchResult }>();
const CACHE_TTL_MS = 3 * 60 * 1000;

export function stripHtml(input?: string): string {
  if (!input) return '';
  return input
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#039;/gi, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

export function parseOpenLicense(
  shortName?: string,
  usageTerms?: string
): OpenLicenseCode | null {
  const combined = `${shortName ?? ''} ${usageTerms ?? ''}`.toUpperCase();
  if (!combined.trim()) return null;

  // Reject non-commercial or no-derivatives licenses strictly
  if (combined.includes('NC') || combined.includes('ND') || combined.includes('FAIR USE')) {
    return null;
  }

  if (combined.includes('CC0') || combined.includes('CC-ZERO')) {
    return 'CC0';
  }
  if (combined.includes('BY-SA')) {
    return 'CC-BY-SA-4.0';
  }
  if (combined.includes('CC BY') || combined.includes('CC-BY')) {
    return 'CC-BY-4.0';
  }
  if (combined.includes('PUBLIC DOMAIN') || combined === 'PD' || combined.includes('PD-')) {
    return 'PD';
  }
  return null;
}

export function inferSampleType(
  title: string,
  categories: string,
  durationSec: number
): SampleType {
  const hay = `${title} ${categories}`.toLowerCase();
  if (hay.includes('loop')) return 'loop';
  if (hay.includes('speech') || hay.includes('pronunciation') || hay.includes('spoken')) {
    return 'speech';
  }
  if (
    hay.includes('ambience') ||
    hay.includes('field recording') ||
    hay.includes('rain') ||
    hay.includes('forest')
  ) {
    return 'ambience';
  }
  if (
    hay.includes('piano') ||
    hay.includes('guitar') ||
    hay.includes('synth') ||
    hay.includes('cello') ||
    hay.includes('instrument')
  ) {
    return 'instrument';
  }
  if (hay.includes('sfx') || hay.includes('sound effect') || hay.includes('foley')) {
    return 'sfx';
  }
  if (durationSec > 0 && durationSec <= 4) return 'one-shot';
  if (durationSec > 35) return 'music';
  return 'sfx';
}

export function cleanCommonsTitle(rawTitle: string): string {
  return rawTitle
    .replace(/^File:/i, '')
    .replace(/\.[a-z0-9]{2,5}$/i, '')
    .replace(/_/g, ' ')
    .trim();
}

export function normalizeCommonsPage(page: CommonsPage): RiffmeshSample | null {
  const info = page.imageinfo?.[0];
  if (!info || !info.url) return null;

  const mime = (info.mime ?? '').toLowerCase();
  if (
    mime &&
    !mime.startsWith('audio/') &&
    !mime.includes('ogg') &&
    !mime.includes('midi')
  ) {
    return null;
  }

  const meta = info.extmetadata ?? {};
  const license = parseOpenLicense(
    meta.LicenseShortName?.value,
    meta.UsageTerms?.value
  );
  if (!license) return null;

  const title = cleanCommonsTitle(page.title);
  const authorName = stripHtml(meta.Artist?.value) || stripHtml(meta.Credit?.value) || 'Wikimedia Commons Contributor';
  const description = stripHtml(meta.ImageDescription?.value);
  const categoriesRaw = stripHtml(meta.Categories?.value);
  const durationSec = Math.max(1, Math.round(Number(info.duration) || 12));
  const sourceUrl = `https://commons.wikimedia.org/?curid=${page.pageid}`;
  const attributionRequired =
    license === 'CC-BY-4.0' ||
    license === 'CC-BY-SA-4.0' ||
    meta.AttributionRequired?.value?.toLowerCase() === 'true';

  const tags = categoriesRaw
    ? categoriesRaw
        .split('|')
        .map((c) => c.trim())
        .filter((c) => c.length > 1 && c.length < 32)
        .slice(0, 6)
    : [];

  return {
    id: `commons:${page.pageid}`,
    title,
    description: description || undefined,
    source: 'commons',
    commonsPageId: page.pageid,
    sourceUrl,
    audioUrl: info.url,
    authorName,
    license,
    attributionRequired,
    attributionText: `"${title}" by ${authorName} (${license}) — ${sourceUrl}`,
    type: inferSampleType(title, categoriesRaw, durationSec),
    mimeType: mime || 'audio/ogg',
    durationSec,
    tags
  };
}

export async function searchCommonsAudio(
  options: CommonsSearchOptions = {}
): Promise<CommonsSearchResult> {
  const {
    query = '',
    category = '',
    continueToken = null,
    limit = 24,
    endpoint = DEFAULT_COMMONS_ENDPOINT,
    userAgent = DEFAULT_API_USER_AGENT
  } = options;

  const params = new URLSearchParams({
    action: 'query',
    prop: 'imageinfo',
    iiprop: 'url|mime|size|duration|extmetadata|mediatype|timestamp',
    format: 'json',
    formatversion: '2',
    origin: '*'
  });

  if (category) {
    params.set('generator', 'categorymembers');
    params.set('gcmtitle', `Category:${category}`);
    params.set('gcmtype', 'file');
    params.set('gcmlimit', String(limit));
    if (continueToken) {
      params.set('gcmcontinue', continueToken);
    }
  } else {
    const cleanQuery = query.trim();
    const gsrsearch = cleanQuery
      ? `${cleanQuery} filetype:audio`
      : 'filetype:audio';
    params.set('generator', 'search');
    params.set('gsrnamespace', '6');
    params.set('gsrsearch', gsrsearch);
    params.set('gsrlimit', String(limit));
    if (continueToken) {
      params.set('gsroffset', continueToken);
    }
  }

  const cacheKey = `${endpoint}?${params.toString()}`;
  const cached = responseCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.data;
  }

  const res = await fetch(cacheKey, {
    headers: {
      'Api-User-Agent': userAgent
    }
  });

  if (!res.ok) {
    throw new Error(`Commons API error (${res.status})`);
  }

  const json = (await res.json()) as CommonsApiResponse;
  const pages = json.query?.pages ?? [];
  const samples = pages
    .map(normalizeCommonsPage)
    .filter((s): s is RiffmeshSample => s !== null);

  const nextToken =
    json.continue?.gcmcontinue ??
    (json.continue?.gsroffset !== undefined
      ? String(json.continue.gsroffset)
      : null);

  const result: CommonsSearchResult = {
    samples,
    continueToken: nextToken,
    source: 'commons-live'
  };

  responseCache.set(cacheKey, {
    expiresAt: Date.now() + CACHE_TTL_MS,
    data: result
  });

  return result;
}
