import React from 'react';
import { Text } from 'react-native';
import { BottomSheet, isSheetOpen } from './index';
import { renderWithTheme } from './testing';

it('knows whether a sheet is open, through closing and unmounting', () => {
  const sheet = (visible: boolean) => <BottomSheet visible={visible} onClose={() => undefined}><Text>x</Text></BottomSheet>;
  const view = renderWithTheme(sheet(false));
  expect(isSheetOpen()).toBe(false);
  view.rerenderWithTheme(sheet(true));
  expect(isSheetOpen()).toBe(true);
  view.rerenderWithTheme(sheet(false));
  expect(isSheetOpen()).toBe(false);
  view.rerenderWithTheme(sheet(true));
  view.unmount();
  expect(isSheetOpen()).toBe(false);
});
