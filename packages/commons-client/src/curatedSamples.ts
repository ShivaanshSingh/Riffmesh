import type { RiffmeshSample } from './index';

/**
 * Curated open-licensed sample metadata used when offline or as initial
 * community seed items alongside live Wikimedia Commons search results.
 */
export const CURATED_OPEN_SAMPLES: RiffmeshSample[] = [
  {
    id: 'riffmesh:kyoto-rain',
    title: 'Kyoto Station Rain Ambience',
    description: 'Binaural light rain under station awning, clean stereo field recording.',
    source: 'riffmesh',
    sourceUrl: 'https://riffmesh.org/library',
    audioUrl: '',
    authorName: 'Shivaansh Singh',
    license: 'CC0',
    attributionRequired: false,
    attributionText: '"Kyoto Station Rain Ambience" by Shivaansh Singh (CC0) — https://riffmesh.org/library',
    type: 'ambience',
    mimeType: 'audio/wav',
    durationSec: 42,
    bpm: null,
    musicalKey: null,
    tags: ['rain', 'ambience', 'field-recording', 'stereo']
  },
  {
    id: 'riffmesh:obsidian-808',
    title: 'Obsidian Sub 808 Loop',
    description: 'Warm analog saturated 808 groove at 140 BPM in F minor.',
    source: 'riffmesh',
    sourceUrl: 'https://riffmesh.org/library',
    audioUrl: '',
    authorName: 'Shivaansh Singh',
    license: 'CC-BY-4.0',
    attributionRequired: true,
    attributionText: '"Obsidian Sub 808 Loop" by Shivaansh Singh (CC-BY-4.0) — https://riffmesh.org/library',
    type: 'loop',
    mimeType: 'audio/wav',
    durationSec: 14,
    bpm: 140,
    musicalKey: 'Fm',
    tags: ['808', 'hip-hop', 'trap', 'bass', 'loop']
  },
  {
    id: 'riffmesh:felt-piano-cue',
    title: 'Glass Cathedrals Felt Chord',
    description: 'Close-miked felt upright piano arpeggio with subtle tape flutter.',
    source: 'riffmesh',
    sourceUrl: 'https://riffmesh.org/library',
    audioUrl: '',
    authorName: 'Shivaansh Singh',
    license: 'CC-BY-4.0',
    attributionRequired: true,
    attributionText: '"Glass Cathedrals Felt Chord" by Shivaansh Singh (CC-BY-4.0) — https://riffmesh.org/library',
    type: 'instrument',
    mimeType: 'audio/wav',
    durationSec: 18,
    bpm: 74,
    musicalKey: 'Dm',
    tags: ['piano', 'cinematic', 'felt', 'score']
  },
  {
    id: 'riffmesh:tape-rimshot',
    title: 'Analog Tape Rimshot 01',
    description: 'Crisp snare rim transient recorded through 15 IPS cassette saturation.',
    source: 'riffmesh',
    sourceUrl: 'https://riffmesh.org/library',
    audioUrl: '',
    authorName: 'Riffmesh Community',
    license: 'CC0',
    attributionRequired: false,
    attributionText: '"Analog Tape Rimshot 01" by Riffmesh Community (CC0) — https://riffmesh.org/library',
    type: 'one-shot',
    mimeType: 'audio/wav',
    durationSec: 2,
    bpm: null,
    musicalKey: null,
    tags: ['drum', 'rimshot', 'one-shot', 'tape']
  },
  {
    id: 'riffmesh:prism-riser',
    title: 'Prism Glass Riser SFX',
    description: 'Clean harmonic sweep riser for film transitions and trailers.',
    source: 'riffmesh',
    sourceUrl: 'https://riffmesh.org/library',
    audioUrl: '',
    authorName: 'Riffmesh Community',
    license: 'CC-BY-SA-4.0',
    attributionRequired: true,
    attributionText: '"Prism Glass Riser SFX" by Riffmesh Community (CC-BY-SA-4.0) — https://riffmesh.org/library',
    type: 'sfx',
    mimeType: 'audio/wav',
    durationSec: 6,
    bpm: null,
    musicalKey: 'C',
    tags: ['sfx', 'riser', 'transition', 'cinematic']
  }
];
