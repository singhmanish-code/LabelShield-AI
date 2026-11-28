import { describe, it, expect } from 'vitest';
import { compressionSize, scoreTone, scanInputSchema } from '../lib/labelshield';
describe('Transparency score bands', () => {
  it('uses green for 80 through 100', () => { expect(scoreTone(80)).toBe('safe'); expect(scoreTone(100)).toBe('safe'); });
  it('uses amber for 50 through 79', () => { expect(scoreTone(50)).toBe('moderate'); expect(scoreTone(79)).toBe('moderate'); });
  it('uses red for 0 through 49', () => { expect(scoreTone(0)).toBe('risk'); expect(scoreTone(49)).toBe('risk'); });
});
describe('Label photo preparation', () => {
  it('limits width to 1024 and preserves aspect ratio', () => { expect(compressionSize(2048, 1536)).toEqual({ width: 1024, height: 768 }); });
  it('does not upscale smaller images', () => { expect(compressionSize(600, 900)).toEqual({ width: 600, height: 900 }); });
  it('requires exactly one image or demo sample', () => { expect(scanInputSchema.safeParse({ profiles: ['Standard'] }).success).toBe(false); expect(scanInputSchema.safeParse({ profiles: ['Diabetic'], sample: 'protein' }).success).toBe(true); });
});