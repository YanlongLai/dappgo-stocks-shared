import React from 'react';
import { Platform, RefreshControl, ScrollView, StyleSheet } from 'react-native';
import { render } from '@testing-library/react-native';
import { systemSafeAreaPlan } from './system-safe-area';
import { ScreenScroll } from './ScrollChrome';

const SAFE = { top: 62, bottom: 34, tabBar: 49 };
const theme = { accent: '#fc0', onAccent: '#000', card: '#111', border: '#222', background: '#000', textHeading: '#fff', textMuted: '#aaa', text: { label: {}, body: {} } };
const labels = { backToTop: 'top', backToWhereYouWere: 'return', back: 'back' };

describe('systemSafeAreaPlan', () => {
  it('iOS: the system adds the safe areas, so they come out of the padding', () => {
    const plan = systemSafeAreaPlan('ios', SAFE, { padding: 16, paddingTop: 62 + 56 + 16, paddingBottom: 34 + 49 + 48 }, 62 + 56);
    expect(plan.contentInsetAdjustmentBehavior).toBe('automatic');
    expect(plan.topInset).toBe(62);
    const flat = StyleSheet.flatten(plan.contentContainerStyle);
    expect(flat.paddingTop).toBe(56 + 16);
    expect(flat.paddingBottom).toBe(48);
    expect(flat.padding).toBe(16);
    expect(plan.progressViewOffset).toBe(56);
  });

  it('iOS: falls back to paddingVertical / padding and never goes below 0', () => {
    const plan = systemSafeAreaPlan('ios', SAFE, [{ padding: 16 }, { paddingVertical: 100 }]);
    const flat = StyleSheet.flatten(plan.contentContainerStyle);
    expect(flat.paddingTop).toBe(38);
    expect(flat.paddingBottom).toBe(17);
    expect(StyleSheet.flatten(systemSafeAreaPlan('ios', SAFE, { padding: 16 }).contentContainerStyle).paddingTop).toBe(0);
    expect(systemSafeAreaPlan('ios', SAFE, undefined).progressViewOffset).toBeUndefined();
  });

  it('Android: "never" and the padding unchanged', () => {
    const style = { paddingTop: 134 };
    const plan = systemSafeAreaPlan('android', SAFE, style, 118);
    expect(plan).toEqual({ contentInsetAdjustmentBehavior: 'never', topInset: 0, contentContainerStyle: style, progressViewOffset: 118 });
  });
});

describe('ScreenScroll systemSafeArea', () => {
  const original = Platform.OS;
  afterEach(() => { Platform.OS = original; });

  function renderScroll() {
    const utils = render(
      <ScreenScroll
        theme={theme}
        labels={labels}
        bottom={100}
        systemSafeArea={SAFE}
        contentContainerStyle={{ paddingTop: 62 + 56 + 16, paddingBottom: 34 + 49 + 48 }}
        refreshControl={<RefreshControl refreshing={false} onRefresh={() => {}} progressViewOffset={62 + 56} />}
      />,
    );
    return utils.UNSAFE_getByType(ScrollView).props;
  }

  it('iOS: passes automatic, trimmed padding and spinner offset to the ScrollView', () => {
    Platform.OS = 'ios';
    const props = renderScroll();
    expect(props.contentInsetAdjustmentBehavior).toBe('automatic');
    expect(StyleSheet.flatten(props.contentContainerStyle)).toMatchObject({ paddingTop: 72, paddingBottom: 48 });
    expect(props.refreshControl.props.progressViewOffset).toBe(56);
  });

  it('Android: passes never and the original padding', () => {
    Platform.OS = 'android';
    const props = renderScroll();
    expect(props.contentInsetAdjustmentBehavior).toBe('never');
    expect(StyleSheet.flatten(props.contentContainerStyle)).toMatchObject({ paddingTop: 134, paddingBottom: 131 });
    expect(props.refreshControl.props.progressViewOffset).toBe(118);
  });
});
