jest.mock('uuid', () => ({
  v4: jest.fn(() => '00000000-0000-4000-8000-000000000000'),
}));

import { DATE_F_ISO } from './constants';
import {
  isEnabledEnvValue,
  isValidDate,
  parseDateRange,
  strToDate,
} from './helpers';

describe('date helpers', () => {
  it('parses Vietnamese date ranges with day before month', () => {
    const dateRange = parseDateRange('01/06/2026 - 05/06/2026');

    expect(dateRange).not.toBeNull();
    expect(dateRange?.start.format(DATE_F_ISO)).toBe('2026-06-01');
    expect(dateRange?.end.format(DATE_F_ISO)).toBe('2026-06-05');
  });

  it('validates custom date formats strictly', () => {
    expect(isValidDate('01/06/2026')).toBe(true);
    expect(strToDate('05/06/2026')?.format(DATE_F_ISO)).toBe('2026-06-05');
    expect(isValidDate('31/02/2026')).toBe(false);
  });
});

describe('env helpers', () => {
  it('treats true-like env values as enabled', () => {
    expect(isEnabledEnvValue(true)).toBe(true);
    expect(isEnabledEnvValue('true')).toBe(true);
    expect(isEnabledEnvValue('TRUE')).toBe(true);
    expect(isEnabledEnvValue('1')).toBe(true);
  });

  it('treats false-like or missing env values as disabled', () => {
    expect(isEnabledEnvValue(false)).toBe(false);
    expect(isEnabledEnvValue('false')).toBe(false);
    expect(isEnabledEnvValue('0')).toBe(false);
    expect(isEnabledEnvValue(undefined)).toBe(false);
  });
});
