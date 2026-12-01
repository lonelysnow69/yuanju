import { describe, expect, it } from 'vitest';
import { auraRadiusEnvelope, pagodaLibraryDetailRole } from './Pagoda3D';

describe('pagoda aura envelope', () => {
  it('narrows continuously from the base and converges at the tower tip', () => {
    const radii = Array.from({ length: 101 }, (_, index) => auraRadiusEnvelope(index / 100));

    expect(radii[0]).toBeCloseTo(.68, 5);
    expect(radii.at(-1)).toBeCloseTo(0, 8);
    expect(radii.every((radius, index) => index === 0 || radius <= radii[index - 1])).toBe(true);
  });
});

describe('pagoda library window details', () => {
  it('identifies physical glass, book spines and recessed shelf interiors from the Blender model', () => {
    expect(pagodaLibraryDetailRole('L4 teal panels 07 | Recessed turquoise enamel')).toBe('window-glass');
    expect(pagodaLibraryDetailRole('L4 book spines 2')).toBe('book-spines');
    expect(pagodaLibraryDetailRole('L4 recessed interior')).toBe('shelf-interior');
    expect(pagodaLibraryDetailRole('Roof 4 hanging bells')).toBeNull();
  });
});
