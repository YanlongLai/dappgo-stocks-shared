import React from 'react';
import { Modal, Platform, StatusBar, StyleSheet, Text } from 'react-native';
import { act, fireEvent, screen } from '@testing-library/react-native';
import type { GuideEvent } from '../../mobile/guide/guide-state';
import { GuideProvider, GuideTarget, SECTION_ICONS, WelcomePager, dimPath, tourLayout, useGuideTour, type GuideTourRun } from './index';
import { renderWithTheme } from './testing';

const pages = [
  { key: 'a', kind: 'market' as const, title: 'US stocks in three minutes a day', body: 'Open the dashboard.' },
  { key: 'b', kind: 'myStocks' as const, title: 'Follow your stocks', body: 'Tap the star.' },
  { key: 'c', kind: 'signals' as const, title: 'Signals are research', body: 'Not advice.' },
];
const labels = { next: 'Next', skip: 'Skip', primary: 'Pick a few stocks', secondary: 'Look around first' };

describe('WelcomePager', () => {
  it('walks the pages, then ends with the primary action', () => {
    const onFinish = jest.fn();
    const events: GuideEvent[] = [];
    renderWithTheme(<WelcomePager guide="welcome" pages={pages} labels={labels} footnote="Not investment advice." onFinish={onFinish} onEvent={(e) => events.push(e)} />);
    expect(screen.getByText(`icon:${SECTION_ICONS.market}`, { includeHiddenElements: true })).toBeTruthy();
    expect(screen.getByText('Not investment advice.')).toBeTruthy();
    fireEvent.press(screen.getByTestId('welcome-primary')); // Next
    fireEvent.press(screen.getByTestId('welcome-primary')); // Next
    expect(screen.getByText('Pick a few stocks')).toBeTruthy();
    expect(screen.queryByTestId('welcome-skip')).toBeNull(); // no skip on the last page
    fireEvent.press(screen.getByTestId('welcome-primary'));
    expect(onFinish).toHaveBeenCalledWith('primary');
    expect(events.map((e) => e.type)).toEqual(['guide_started', 'guide_step', 'guide_step', 'guide_step', 'guide_completed']);
  });

  it('can be skipped from the first page, and the secondary action ends it too', () => {
    const onFinish = jest.fn();
    const first = renderWithTheme(<WelcomePager guide="welcome" pages={pages} labels={labels} onFinish={onFinish} />);
    fireEvent.press(screen.getByRole('button', { name: 'Skip' }));
    expect(onFinish).toHaveBeenLastCalledWith('skipped');
    first.unmount();
    renderWithTheme(<WelcomePager guide="welcome2" pages={pages.slice(0, 1)} labels={labels} onFinish={onFinish} />);
    fireEvent.press(screen.getByTestId('welcome-secondary'));
    expect(onFinish).toHaveBeenLastCalledWith('secondary');
  });

  it('a double tap moves one page, and the last page finishes once', () => {
    const onFinish = jest.fn();
    renderWithTheme(<WelcomePager guide="welcome" pages={pages} labels={labels} onFinish={onFinish} />);
    fireEvent.press(screen.getByTestId('welcome-primary'));
    fireEvent.press(screen.getByTestId('welcome-primary')); // second tap of a double tap on page 1 → page 3
    expect(onFinish).not.toHaveBeenCalled();
    fireEvent.press(screen.getByTestId('welcome-primary'));
    fireEvent.press(screen.getByTestId('welcome-primary'));
    expect(onFinish).toHaveBeenCalledTimes(1);
  });
});

const boxes: Record<string, { x: number; y: number; width: number; height: number } | null> = {
  market: { x: 16, y: 120, width: 360, height: 180 },
  stocks: { x: 16, y: 340, width: 360, height: 220 },
  hidden: null,
};

function Screen({ run }: { run: GuideTourRun }) {
  const tour = useGuideTour();
  return (
    <>
      <GuideTarget id="market"><Text>Market</Text></GuideTarget>
      <GuideTarget id="hidden"><Text>Hidden</Text></GuideTarget>
      <GuideTarget id="stocks"><Text>Stocks</Text></GuideTarget>
      <Text onPress={() => tour.start(run)}>start</Text>
      <Text onPress={() => tour.stop()}>stop</Text>
      <Text onPress={() => tour.stop('another-guide')}>stop other</Text>
    </>
  );
}

function renderTour(run: GuideTourRun) {
  const measure = jest.fn(async (node: { props?: { testID?: string } }) => {
    const id = String(node?.props?.testID ?? '').replace('guide-target-', '');
    return boxes[id] ?? null;
  });
  // GuideTarget registers the host View; the test measure reads its testID.
  const utils = renderWithTheme(<GuideProvider measure={measure as never} settle={NOW}><Screen run={run} /></GuideProvider>);
  return { ...utils, measure };
}

/** Measure back to back and do not poll: the tests drive every measurement. */
const NOW = { intervalMs: 0, pollMs: 0 };

const tourLabels = { next: 'Next', done: 'Got it', skip: 'Skip', step: '{value}' };

describe('GuideTour', () => {
  it('points at each block in turn, skips one that is not on screen, and finishes', async () => {
    const onFinish = jest.fn();
    const events: GuideEvent[] = [];
    renderTour({
      guide: 'dashboard',
      steps: [
        { target: 'market', text: 'Today’s market is here.' },
        { target: 'hidden', text: 'never shown' },
        { target: 'stocks', text: 'Your stocks are here.' },
      ],
      labels: tourLabels,
      onFinish,
      onEvent: (e) => events.push(e),
    });
    await act(async () => { fireEvent.press(screen.getByText('start')); });
    expect(screen.getByText('Today’s market is here.')).toBeTruthy();
    expect(screen.getByText('1 / 3')).toBeTruthy();
    await act(async () => { fireEvent.press(screen.getByTestId('guide-tour-next')); });
    expect(screen.queryByText('never shown')).toBeNull();
    expect(screen.getByText('Your stocks are here.')).toBeTruthy();
    expect(screen.getByText('Got it')).toBeTruthy();
    await act(async () => { fireEvent.press(screen.getByTestId('guide-tour-next')); });
    expect(screen.queryByTestId('guide-tour')).toBeNull();
    expect(onFinish).toHaveBeenCalledWith('completed');
    expect(events.map((e) => e.type)).toEqual(['guide_started', 'guide_step', 'guide_step', 'guide_completed']);
  });

  it('skip ends the tour and says at which step', async () => {
    const onFinish = jest.fn();
    const events: GuideEvent[] = [];
    renderTour({
      guide: 'dashboard',
      steps: [{ target: 'market', text: 'one' }, { target: 'stocks', text: 'two' }],
      labels: tourLabels,
      onFinish,
      onEvent: (e) => events.push(e),
    });
    await act(async () => { fireEvent.press(screen.getByText('start')); });
    await act(async () => { fireEvent.press(screen.getByTestId('guide-tour-skip')); });
    expect(onFinish).toHaveBeenCalledWith('skipped');
    expect(events.at(-1)).toEqual({ type: 'guide_skipped', guide: 'dashboard', step: 1 });
  });

  it('stop() ends the run as interrupted: overlay gone, not reported as skipped or completed', async () => {
    const onFinish = jest.fn();
    const events: GuideEvent[] = [];
    renderTour({
      guide: 'dashboard',
      steps: [{ target: 'market', text: 'one' }, { target: 'stocks', text: 'two' }],
      labels: tourLabels,
      onFinish,
      onEvent: (e) => events.push(e),
    });
    await act(async () => { fireEvent.press(screen.getByText('start')); });
    expect(screen.getByText('one')).toBeTruthy();
    await act(async () => { fireEvent.press(screen.getByText('stop other')); });
    expect(screen.getByText('one')).toBeTruthy(); // another guide's stop does nothing
    await act(async () => { fireEvent.press(screen.getByText('stop')); });
    expect(screen.queryByTestId('guide-tour')).toBeNull();
    expect(onFinish).toHaveBeenCalledTimes(1);
    expect(onFinish).toHaveBeenCalledWith('interrupted');
    expect(events.map((e) => e.type)).toEqual(['guide_started', 'guide_step']);
    await act(async () => { fireEvent.press(screen.getByText('stop')); }); // no run: no-op
    expect(onFinish).toHaveBeenCalledTimes(1);
    await act(async () => { fireEvent.press(screen.getByText('start')); }); // can start again
    expect(screen.getByText('one')).toBeTruthy();
  });

  it('a tour whose targets are all off screen ends at once without showing', async () => {
    const onFinish = jest.fn();
    renderTour({ guide: 'x', steps: [{ target: 'hidden', text: 'nothing' }], labels: tourLabels, onFinish });
    await act(async () => { fireEvent.press(screen.getByText('start')); });
    expect(screen.queryByTestId('guide-tour')).toBeNull();
    expect(onFinish).toHaveBeenCalledWith('unavailable'); // not seen: the app may try again later
  });

  it('start while a tour is showing is ignored, and finish is reported once', async () => {
    const onFinish = jest.fn();
    let started: boolean[] = [];
    function Twice() {
      const tour = useGuideTour();
      const run = { guide: 'a', steps: [{ target: 'market', text: 'one' }, { target: 'stocks', text: 'two' }], labels: tourLabels, onFinish };
      return (
        <>
          <GuideTarget id="market"><Text>Market</Text></GuideTarget>
          <GuideTarget id="stocks"><Text>Stocks</Text></GuideTarget>
          <Text onPress={() => { started = [tour.start(run), tour.start({ ...run, guide: 'b' })]; }}>go</Text>
        </>
      );
    }
    const measure = jest.fn(async (node: { props?: { testID?: string } }) => boxes[String(node?.props?.testID ?? '').replace('guide-target-', '')] ?? null);
    renderWithTheme(<GuideProvider measure={measure as never} settle={NOW}><Twice /></GuideProvider>);
    await act(async () => { fireEvent.press(screen.getByText('go')); });
    expect(started).toEqual([true, false]);
    await act(async () => { fireEvent.press(screen.getByTestId('guide-tour-skip')); });
    expect(onFinish).toHaveBeenCalledTimes(1);
    expect(onFinish).toHaveBeenCalledWith('skipped');
  });

  it('a skip during a pending measure stops the tour; the late result is ignored', async () => {
    const events: GuideEvent[] = [];
    let release: (v: unknown) => void = () => {};
    const measure = jest.fn((node: { props?: { testID?: string } }) => {
      const id = String(node?.props?.testID ?? '').replace('guide-target-', '');
      if (id === 'stocks') return new Promise((r) => { release = () => r(boxes.stocks); });
      return Promise.resolve(boxes[id] ?? null);
    });
    renderWithTheme(
      <GuideProvider measure={measure as never} settle={NOW}>
        <Screen run={{ guide: 'd', steps: [{ target: 'market', text: 'one' }, { target: 'stocks', text: 'two' }], labels: tourLabels, onEvent: (e) => events.push(e) }} />
      </GuideProvider>,
    );
    await act(async () => { fireEvent.press(screen.getByText('start')); });
    await act(async () => { fireEvent.press(screen.getByTestId('guide-tour-next')); }); // measure of 'stocks' pending
    await act(async () => { fireEvent.press(screen.getByTestId('guide-tour-skip')); });
    await act(async () => { release(null); });
    expect(screen.queryByTestId('guide-tour')).toBeNull();
    expect(events.map((e) => e.type)).toEqual(['guide_started', 'guide_step', 'guide_skipped']);
  });
});

/**
 * 2.0.8 freeze: the tour's Modal was presented while the push pre-prompt (a
 * DappGo Modal) presented too. UIKit shows one presented controller at a time:
 * the second present failed and its full-screen host view stayed in the tree,
 * invisible, taking every touch after the tour ended. On iOS the tour must
 * never be a Modal; where it is one (Android) it is mounted once per run.
 */
describe('GuideTour hosting (no stacked native presentations)', () => {
  const steps = [{ target: 'market', text: 'one' }, { target: 'stocks', text: 'two' }];
  const replaced: jest.ReplaceProperty<typeof Platform.OS>[] = [];
  const setOS = (os: typeof Platform.OS) => { replaced.push(jest.replaceProperty(Platform, 'OS', os)); };
  afterEach(() => { while (replaced.length) replaced.pop()?.restore(); });

  async function walk() {
    const onFinish = jest.fn();
    renderTour({ guide: 'dashboard', steps, labels: tourLabels, onFinish });
    expect(screen.UNSAFE_queryAllByType(Modal)).toHaveLength(0); // nothing before start
    await act(async () => { fireEvent.press(screen.getByText('start')); });
    const first = screen.getByTestId('guide-tour');
    const modalsAtStep1 = screen.UNSAFE_queryAllByType(Modal);
    await act(async () => { fireEvent.press(screen.getByTestId('guide-tour-next')); });
    expect(screen.getByText('two')).toBeTruthy();
    // The same overlay (same host instance): never unmounted and remounted between steps.
    expect(screen.getByTestId('guide-tour')).toBe(first);
    const modalsAtStep2 = screen.UNSAFE_queryAllByType(Modal);
    await act(async () => { fireEvent.press(screen.getByTestId('guide-tour-next')); });
    expect(onFinish).toHaveBeenCalledWith('completed');
    expect(screen.queryByTestId('guide-tour')).toBeNull();
    expect(screen.UNSAFE_queryAllByType(Modal)).toHaveLength(0); // nothing left over after the run
    return { modalsAtStep1, modalsAtStep2 };
  }

  it('iOS: the overlay is an in-tree View, never an RN Modal, and it takes the touches outside the bubble', async () => {
    setOS('ios');
    const { modalsAtStep1, modalsAtStep2 } = await walk();
    expect(modalsAtStep1).toHaveLength(0);
    expect(modalsAtStep2).toHaveLength(0);
  });

  it('iOS: the in-tree overlay blocks the screen under it while shown', async () => {
    setOS('ios');
    renderTour({ guide: 'dashboard', steps, labels: tourLabels });
    await act(async () => { fireEvent.press(screen.getByText('start')); });
    const overlay = screen.getByTestId('guide-tour');
    expect(overlay.props.onStartShouldSetResponder?.()).toBe(true);
    expect(overlay.props.accessibilityViewIsModal).toBe(true);
  });

  it('iOS: a Modal opened by the app during the tour does not change the tour (no second presentation from the kit)', async () => {
    setOS('ios');
    function WithSheet() {
      const [open, setOpen] = React.useState(false);
      return open
        ? <Modal visible transparent><Text>push pre-prompt</Text></Modal>
        : <Text onPress={() => setOpen(true)}>open sheet</Text>;
    }
    const measure = jest.fn(async (node: { props?: { testID?: string } }) => boxes[String(node?.props?.testID ?? '').replace('guide-target-', '')] ?? null);
    const run = { guide: 'dashboard', steps, labels: tourLabels };
    renderWithTheme(<GuideProvider measure={measure as never} settle={NOW}><Screen run={run} /><WithSheet /></GuideProvider>);
    await act(async () => { fireEvent.press(screen.getByText('start')); });
    await act(async () => { fireEvent.press(screen.getByText('open sheet')); });
    expect(screen.UNSAFE_queryAllByType(Modal)).toHaveLength(1); // only the app's own
    expect(screen.getByText('push pre-prompt')).toBeTruthy();
    expect(screen.getByTestId('guide-tour')).toBeTruthy();
    await act(async () => { fireEvent.press(screen.getByTestId('guide-tour-skip')); });
    expect(screen.queryByTestId('guide-tour')).toBeNull();
  });

  it('Android: exactly one Modal for the whole run, mounted once and gone at the end', async () => {
    setOS('android');
    const { modalsAtStep1, modalsAtStep2 } = await walk();
    expect(modalsAtStep1).toHaveLength(1);
    expect(modalsAtStep2).toHaveLength(1);
    expect(modalsAtStep2[0]).toBe(modalsAtStep1[0]);
  });

  it('Android: the highlight allows for the status bar, which the Modal starts under and the measured place does not', async () => {
    const topOn = async (os: typeof Platform.OS) => {
      setOS(os);
      const view = renderTour({ guide: 'dashboard', steps, labels: tourLabels });
      await act(async () => { fireEvent.press(screen.getByText('start')); });
      const { top } = StyleSheet.flatten(screen.getByTestId('guide-tour-hole').props.style);
      view.unmount();
      return top as number;
    };
    const height = jest.replaceProperty(StatusBar, 'currentHeight', 24);
    const ios = await topOn('ios');
    expect(await topOn('android')).toBe(ios + 24);
    height.restore();
  });
});

describe('tourLayout', () => {
  const win = { width: 400, height: 860 };
  const insets = { top: 48, bottom: 34 };
  it('puts the bubble under a block near the top and above a block near the bottom', () => {
    expect(tourLayout({ x: 16, y: 120, width: 368, height: 180 }, win, insets).bubble).toEqual({ top: 120 + 180 + 6 + 12 });
    expect(tourLayout({ x: 16, y: 600, width: 368, height: 180 }, win, insets).bubble).toEqual({ bottom: 860 - (600 - 6) + 12 });
  });
  it('a block as tall as the screen keeps the bubble inside the safe area (never off screen)', () => {
    const { bubble, hole } = tourLayout({ x: 0, y: -40, width: 400, height: 1000 }, win, insets);
    expect(bubble).toEqual({ bottom: 34 + 16 });
    expect(hole.top).toBe(0);
    expect(hole.top + hole.height).toBeLessThanOrEqual(860);
  });
  it("the highlight's corners follow the block's: concentric by default, square for radius 0, never past half the hole", () => {
    expect(tourLayout({ x: 16, y: 120, width: 368, height: 180 }, win, insets).radius).toBe(14 + 6);
    expect(tourLayout({ x: 16, y: 120, width: 368, height: 180 }, win, insets, 0).radius).toBe(0);
    expect(tourLayout({ x: 300, y: 50, width: 20, height: 10 }, win, insets, 30).radius).toBe((10 + 12) / 2);
  });
  it('the dim is the whole screen minus a rounded hole (even-odd), arcs only when rounded', () => {
    const d = dimPath({ left: 10, top: 100, width: 200, height: 80 }, 20);
    expect(d.startsWith('M-10000 -10000H20000V20000H-10000Z M30 100H190A20 20 0 0 1 210 120')).toBe(true);
    expect(dimPath({ left: 10, top: 100, width: 200, height: 80 }, 500)).toContain('A40 40'); // capped at half the hole
    expect(dimPath({ left: 10, top: 100, width: 200, height: 80 }, 0)).toContain('M10 100H210A0 0');
  });
});

describe('outside a provider', () => {
  it('start does nothing', () => {
    function Lonely() {
      const tour = useGuideTour();
      return <Text onPress={() => tour.start({ guide: 'x', steps: [{ target: 'a', text: 't' }], labels: tourLabels })}>go</Text>;
    }
    renderWithTheme(<Lonely />);
    fireEvent.press(screen.getByText('go'));
    expect(screen.queryByTestId('guide-tour')).toBeNull();
  });
});
