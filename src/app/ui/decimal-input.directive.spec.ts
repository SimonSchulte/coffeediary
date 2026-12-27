import {parseDecimal} from './decimal-input.directive';

describe('parseDecimal', () => {
  it('versteht Komma und Punkt', () => {
    expect(parseDecimal('4,25')).toBe(4.25);
    expect(parseDecimal(' 36.5 ')).toBe(36.5);
    expect(parseDecimal('18')).toBe(18);
  });

  it('unterscheidet leer von ungültig', () => {
    expect(parseDecimal('')).toBeNull();
    for (const text of ['-5', '4,', '1.234,5', 'abc']) expect(parseDecimal(text)).toBeNaN();
    expect(parseDecimal('2,5', true)).toBeNaN();
  });
});
