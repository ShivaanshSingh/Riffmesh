import { describe, expect, it } from 'vitest';
import {
  cleanCommonsTitle,
  normalizeCommonsPage,
  parseOpenLicense,
  stripHtml
} from './commonsApi';

describe('@riffmesh/commons-client', () => {
  it('filters and normalizes open licenses while rejecting NC/ND', () => {
    expect(parseOpenLicense('CC0', '')).toBe('CC0');
    expect(parseOpenLicense('CC BY 4.0', '')).toBe('CC-BY-4.0');
    expect(parseOpenLicense('CC BY-SA 3.0', '')).toBe('CC-BY-SA-4.0');
    expect(parseOpenLicense('Public domain', '')).toBe('PD');
    expect(parseOpenLicense('CC BY-NC-SA 4.0', '')).toBeNull();
    expect(parseOpenLicense('CC BY-ND 4.0', '')).toBeNull();
    expect(parseOpenLicense('Fair use', '')).toBeNull();
  });

  it('strips HTML and cleans File: prefixes', () => {
    expect(stripHtml('<a href="#">Jane Doe</a> &amp; Co.')).toBe('Jane Doe & Co.');
    expect(cleanCommonsTitle('File:Thunder_clap_01.ogg')).toBe('Thunder clap 01');
  });

  it('normalizes a valid Commons audio page with auto-attribution', () => {
    const sample = normalizeCommonsPage({
      pageid: 12345,
      title: 'File:Forest_stream_loop.ogg',
      imageinfo: [
        {
          url: 'https://upload.wikimedia.org/wikipedia/commons/a/ab/Forest_stream_loop.ogg',
          mime: 'application/ogg',
          duration: 16.4,
          extmetadata: {
            LicenseShortName: { value: 'CC BY 4.0' },
            Artist: { value: '<span>Alex Field</span>' },
            Categories: { value: 'Field recordings|Nature sounds' }
          }
        }
      ]
    });

    expect(sample).not.toBeNull();
    expect(sample?.license).toBe('CC-BY-4.0');
    expect(sample?.authorName).toBe('Alex Field');
    expect(sample?.type).toBe('loop');
    expect(sample?.attributionText).toContain('https://commons.wikimedia.org/?curid=12345');
  });
});
