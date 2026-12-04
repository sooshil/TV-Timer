import { describe, expect, it } from 'vitest';
import { formatCountdown, formatOvertime, formatStopwatch, remainingSeconds } from '../src/core/format.js';

describe('remainingSeconds', () => {
  it('rounds up partial seconds', () => {
    expect(remainingSeconds(1)).toBe(1);
    expect(remainingSeconds(999)).toBe(1);
    expect(remainingSeconds(1000)).toBe(1);
    expect(remainingSeconds(1001)).toBe(2);
  });

  it('is zero at or below zero, and for bad input', () => {
    expect(remainingSeconds(0)).toBe(0);
    expect(remainingSeconds(-500)).toBe(0);
    expect(remainingSeconds(NaN)).toBe(0);
  });
});

describe('formatCountdown (compact)', () => {
  it('shows the full starting value, not one second less (v1 bug)', () => {
    expect(formatCountdown(3_600_000)).toBe('1:00:00');
    expect(formatCountdown(3_599_001)).toBe('1:00:00');
    expect(formatCountdown(3_599_000)).toBe('59:59');
  });

  it('only shows 0 once time has actually run out (v1 bug)', () => {
    expect(formatCountdown(1)).toBe('1');
    expect(formatCountdown(999)).toBe('1');
    expect(formatCountdown(0)).toBe('0');
  });

  it('drops leading units', () => {
    expect(formatCountdown(65_000)).toBe('1:05');
    expect(formatCountdown(60_000)).toBe('1:00');
    expect(formatCountdown(59_999)).toBe('1:00');
    expect(formatCountdown(59_000)).toBe('59');
    expect(formatCountdown(9_000)).toBe('9');
    expect(formatCountdown(86_400_000)).toBe('24:00:00');
  });
});

describe('formatCountdown (full)', () => {
  it('always shows HH:MM:SS', () => {
    expect(formatCountdown(2_700_000, 'full')).toBe('00:45:00');
    expect(formatCountdown(9_000, 'full')).toBe('00:00:09');
    expect(formatCountdown(0, 'full')).toBe('00:00:00');
  });
});

describe('formatOvertime', () => {
  it('counts up from +0:00, rounded down', () => {
    expect(formatOvertime(0)).toBe('+0:00');
    expect(formatOvertime(999)).toBe('+0:00');
    expect(formatOvertime(42_000)).toBe('+0:42');
    expect(formatOvertime(3_900_000)).toBe('+1:05:00');
  });
});

describe('formatStopwatch', () => {
  it('splits tenths from the main part', () => {
    expect(formatStopwatch(0)).toEqual({ main: '0:00', tenths: '0' });
    expect(formatStopwatch(754_560)).toEqual({ main: '12:34', tenths: '5' });
    expect(formatStopwatch(3_723_400)).toEqual({ main: '1:02:03', tenths: '4' });
  });
});
