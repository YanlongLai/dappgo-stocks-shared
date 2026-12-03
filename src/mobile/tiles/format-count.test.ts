import { formatCount } from './format-count';

it('rounds and adds thousands separators', () => {
  expect(formatCount(0)).toBe('0');
  expect(formatCount(999)).toBe('999');
  expect(formatCount(1836)).toBe('1,836');
  expect(formatCount(1234567.6)).toBe('1,234,568');
});
