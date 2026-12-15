import { isSheetOpen, noteSheetOpen, subscribeSheetOpen } from './sheet-activity';

it('tells when sheets open and close, and stops telling', () => {
  const seen: boolean[] = [];
  const stop = subscribeSheetOpen(() => seen.push(isSheetOpen()));
  const first = noteSheetOpen();
  const second = noteSheetOpen();
  first();
  first(); // a second end does nothing
  second();
  expect(seen).toEqual([true, true, true, false]);
  stop();
  noteSheetOpen()();
  expect(seen).toHaveLength(4);
});
