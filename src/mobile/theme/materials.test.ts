import { materialTint, materials } from './materials';

it('picks the light or dark tint for each tier', () => {
  expect(materialTint('regular', 'light')).toBe('systemMaterialLight');
  expect(materialTint('regular', 'dark')).toBe('systemMaterialDark');
  expect(materialTint('ultraThin', null)).toBe('systemUltraThinMaterialLight');
  expect(Object.values(materials).map((m) => m.intensity)).toEqual([25, 40, 60, 80]);
});
