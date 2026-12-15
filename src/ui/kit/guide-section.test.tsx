import React from 'react';
import { Dimensions, StyleSheet, Text, View } from 'react-native';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react-native';
import type { GuideEvent } from '../../mobile/guide/guide-state';
import {
  Card, GuideProvider, GuideSection, GuideTarget, SECTION_GAP, SectionBodyReset, SectionHeader, sameRect, tourTargetProblems, useGuideTour,
  type GuideTourRun,
} from './index';
import { renderWithTheme } from './testing';

const NOW = { intervalMs: 0, pollMs: 0 };
const labels = { next: 'Next', done: 'Got it', skip: 'Skip', step: '{value}' };
const idOf = (node: { props?: { testID?: string } }) => String(node?.props?.testID ?? '').replace('guide-target-', '');
type Box = { x: number; y: number; width: number; height: number } | null;

function flat(node: { props: { style?: unknown } }) {
  return StyleSheet.flatten(node.props.style as never) ?? {};
}

describe('GuideSection', () => {
  function Section({ withId = true }: { withId?: boolean }) {
    return (
      <GuideSection id={withId ? 'dashboard.market' : undefined} header={{ kind: 'market', title: 'Market today' }} testID="sec">
        <Card testID="first"><Text>one</Text></Card>
        <Card testID="last"><Card testID="nested"><Text>inner</Text></Card></Card>
      </GuideSection>
    );
  }

  it('frames header + body as one section target; the gap below sits outside it', () => {
    renderWithTheme(<GuideProvider><Section /></GuideProvider>);
    const outer = screen.getByTestId('sec');
    const target = screen.getByTestId('guide-target-dashboard.market');
    expect(flat(outer).marginBottom).toBe(SECTION_GAP); // the inter-section gap (24), outside the frame
    expect(flat(target).marginBottom).toBeUndefined();
    // Header and body (with both cards) live inside the measured View; the outer wrapper holds only it.
    expect(within(target).getByText('Market today')).toBeTruthy();
    expect(within(target).getByTestId('sec-body')).toBeTruthy();
    expect(within(target).getByTestId('last')).toBeTruthy();
    expect(flat(screen.getByTestId('sec-body')).gap).toBe(12);
  });

  it('cards in the body drop their own bottom margin (so the last one ends the frame); a card nested in a card keeps it', () => {
    renderWithTheme(<Section />);
    expect(flat(screen.getByTestId('first')).marginBottom).toBe(0);
    expect(flat(screen.getByTestId('last')).marginBottom).toBe(0);
    expect(flat(screen.getByTestId('nested')).marginBottom).toBe(12);
  });

  it('cards inside the app’s own list wrapper keep their gap under SectionBodyReset, or with flushCards={false}', () => {
    const a = renderWithTheme(
      <GuideSection id="s" header={{ kind: 'list', title: 'List' }}>
        <SectionBodyReset><View><Card testID="r1"><Text>1</Text></Card><Card testID="r2"><Text>2</Text></Card></View></SectionBodyReset>
        <Card testID="flush"><Text>3</Text></Card>
      </GuideSection>,
    );
    expect(flat(screen.getByTestId('r1')).marginBottom).toBe(12);
    expect(flat(screen.getByTestId('r2')).marginBottom).toBe(12);
    expect(flat(screen.getByTestId('flush')).marginBottom).toBe(0); // outside the reset the rule still applies
    a.unmount();
    renderWithTheme(
      <GuideSection id="s" header={{ kind: 'list', title: 'List' }} flushCards={false}>
        <View><Card testID="w1"><Text>1</Text></Card><Card testID="w2"><Text>2</Text></Card></View>
      </GuideSection>,
    );
    expect(flat(screen.getByTestId('w1')).marginBottom).toBe(12);
    expect(flat(screen.getByTestId('w2')).marginBottom).toBe(12);
  });

  it('a card outside any section keeps its 12 pt gap', () => {
    renderWithTheme(<Card testID="plain"><Text>x</Text></Card>);
    expect(flat(screen.getByTestId('plain')).marginBottom).toBe(12);
  });

  it('renders the same views and styles with or without a tour provider, and with or without an id', () => {
    const shape = (n: ReturnType<typeof screen.toJSON>): unknown => {
      if (n == null || typeof n === 'string') return n;
      if (Array.isArray(n)) return n.map(shape);
      const { style } = n.props as { style?: unknown };
      return { type: n.type, style: StyleSheet.flatten(style as never) ?? null, children: (n.children ?? []).map((c) => shape(c as never)) };
    };
    const a = renderWithTheme(<Section />);
    const plain = shape(a.toJSON());
    a.unmount();
    const b = renderWithTheme(<GuideProvider><Section /></GuideProvider>);
    const inProvider = shape(b.toJSON());
    b.unmount();
    const c = renderWithTheme(<Section withId={false} />);
    const noId = shape(c.toJSON());
    expect(inProvider).toEqual(plain);
    expect(noId).toEqual(plain);
  });

  it('takes the app’s own header element', () => {
    renderWithTheme(
      <GuideSection id="x" header={<SectionHeader icon="star" title="Mine" />}>
        <Text>body</Text>
      </GuideSection>,
    );
    expect(screen.getByText('Mine')).toBeTruthy();
    expect(screen.getByTestId('guide-target-x')).toBeTruthy();
  });

  it('passes the framed View to viewRef', () => {
    const viewRef = jest.fn();
    renderWithTheme(<GuideSection id="x" header={{ kind: 'market', title: 'M' }} viewRef={viewRef}><Text>b</Text></GuideSection>);
    expect(viewRef).toHaveBeenCalledWith(expect.objectContaining({ props: expect.objectContaining({ testID: 'guide-target-x' }) }));
  });
});

describe('tourTargetProblems (app guard test)', () => {
  it('accepts sections and fixed controls; flags ad-hoc targets and missing ones', () => {
    renderWithTheme(
      <GuideProvider>
        <GuideSection id="market" header={{ kind: 'market', title: 'M' }}><Text>m</Text></GuideSection>
        <GuideTarget id="menu" kind="control"><Text>⋯</Text></GuideTarget>
        <GuideTarget id="adhoc"><Text>a</Text></GuideTarget>
      </GuideProvider>,
    );
    const targets = screen.UNSAFE_getAllByType(GuideTarget).map((t) => t.props as { id: string; kind?: string });
    expect(tourTargetProblems([{ target: 'market' }, { target: 'menu' }], targets)).toEqual([]);
    expect(tourTargetProblems([{ target: 'market' }, { target: 'adhoc' }, { target: 'gone' }], targets)).toEqual([
      { step: 2, target: 'adhoc', problem: 'unframed' },
      { step: 3, target: 'gone', problem: 'missing' },
    ]);
  });
});

describe('GuideProvider measuring', () => {
  function Screen({ run }: { run: GuideTourRun }) {
    const tour = useGuideTour();
    return (
      <>
        <GuideTarget id="market" kind="section"><Text>Market</Text></GuideTarget>
        <GuideTarget id="stocks" kind="section"><Text>Stocks</Text></GuideTarget>
        <GuideTarget id="later" kind="section"><Text>Later</Text></GuideTarget>
        <Text onPress={() => tour.start(run)}>start</Text>
      </>
    );
  }
  const hole = () => flat(screen.getByTestId('guide-tour-hole'));

  it('waits until a block stops moving and frames its final position', async () => {
    // Data arriving above the block moves it: 100 → 300 → 420 → 420.
    const ys = [100, 300, 420, 420, 420];
    let calls = 0;
    const measure = jest.fn(async (node) => (idOf(node) === 'stocks' ? { x: 16, y: ys[Math.min(calls++, ys.length - 1)], width: 360, height: 200 } : null));
    renderWithTheme(<GuideProvider measure={measure as never} settle={NOW}><Screen run={{ guide: 'g', steps: [{ target: 'stocks', text: 'two' }], labels }} /></GuideProvider>);
    await act(async () => { fireEvent.press(screen.getByText('start')); });
    await waitFor(() => expect(screen.getByTestId('guide-tour-hole')).toBeTruthy());
    expect(hole().top).toBe(420 - 6);
    expect(calls).toBe(4);
  });

  it('a block that mounts late (not laid out at first) is waited for, not skipped', async () => {
    const seq: Box[] = [null, null, { x: 0, y: 200, width: 300, height: 100 }, { x: 0, y: 200, width: 300, height: 100 }];
    let calls = 0;
    const onFinish = jest.fn();
    const scrollIntoView = jest.fn();
    const measure = jest.fn(async (node) => (idOf(node) === 'market' ? seq[Math.min(calls++, seq.length - 1)] : null));
    renderWithTheme(<GuideProvider measure={measure as never} settle={NOW}><Screen run={{ guide: 'g', steps: [{ target: 'market', text: 'late block' }], labels, onFinish, scrollIntoView }} /></GuideProvider>);
    await act(async () => { fireEvent.press(screen.getByText('start')); });
    await waitFor(() => expect(screen.getByText('late block')).toBeTruthy());
    expect(hole().top).toBe(194);
    expect(scrollIntoView).not.toHaveBeenCalled(); // not called before the block was laid out
    expect(onFinish).not.toHaveBeenCalled();
  });

  it('unmounting mid-settle cancels silently: no scroll, no onFinish', async () => {
    const onFinish = jest.fn();
    const scrollIntoView = jest.fn();
    const measure = jest.fn(async () => null);
    const view = renderWithTheme(<GuideProvider measure={measure as never} settle={{ intervalMs: 5, timeoutMs: 60, pollMs: 0 }}><Screen run={{ guide: 'g', steps: [{ target: 'market', text: 'x' }], labels, onFinish, scrollIntoView }} /></GuideProvider>);
    await act(async () => { fireEvent.press(screen.getByText('start')); });
    view.unmount();
    const calls = measure.mock.calls.length;
    await new Promise((r) => setTimeout(r, 150));
    expect(measure.mock.calls.length).toBe(calls);
    expect(scrollIntoView).not.toHaveBeenCalled();
    expect(onFinish).not.toHaveBeenCalled();
  });

  it('a scrollIntoView that never resolves cannot hang the tour; a later start works', async () => {
    const onFinish = jest.fn();
    let scrolled = false;
    const measure = jest.fn(async (node) => (idOf(node) === 'later' ? { x: 0, y: scrolled ? 300 : 3000, width: 300, height: 100 } : null));
    const scrollIntoView = jest.fn(() => { scrolled = true; return new Promise<void>(() => {}); }); // scrolls, never reports
    let tour: ReturnType<typeof useGuideTour> | null = null;
    function Grab() { tour = useGuideTour(); return null; }
    renderWithTheme(
      <GuideProvider measure={measure as never} settle={{ intervalMs: 0, pollMs: 0, scrollTimeoutMs: 20 }}>
        <Screen run={{ guide: 'g', steps: [{ target: 'later', text: 'shown after the scroll' }], labels, scrollIntoView, onFinish }} />
        <Grab />
      </GuideProvider>,
    );
    await act(async () => { fireEvent.press(screen.getByText('start')); });
    await waitFor(() => expect(screen.getByText('shown after the scroll')).toBeTruthy());
    await act(async () => { fireEvent.press(screen.getByTestId('guide-tour-next')); });
    expect(onFinish).toHaveBeenCalledWith('completed');
    let again = false;
    await act(async () => { again = tour!.start({ guide: 'h', steps: [{ target: 'later', text: 'again' }], labels }); });
    expect(again).toBe(true);
  });

  it('uses the last measurement when the block never settles within the timeout', async () => {
    let y = 100;
    const measure = jest.fn(async () => ({ x: 0, y: (y += 10), width: 300, height: 100 }));
    renderWithTheme(<GuideProvider measure={measure as never} settle={{ intervalMs: 5, timeoutMs: 20, pollMs: 0 }}><Screen run={{ guide: 'g', steps: [{ target: 'market', text: 'one' }], labels }} /></GuideProvider>);
    await act(async () => { fireEvent.press(screen.getByText('start')); });
    await waitFor(() => expect(screen.getByTestId('guide-tour-hole')).toBeTruthy());
    expect(measure.mock.calls.length).toBe(5); // ceil(20 / 5) + 1 tries
    expect(hole().top).toBe(y - 6);
  });

  it('brings an off-screen block into view instead of skipping it', async () => {
    const events: GuideEvent[] = [];
    let scrolled = false;
    const measure = jest.fn(async (node) => {
      const id = idOf(node);
      if (id === 'market') return { x: 0, y: 100, width: 300, height: 100 };
      if (id === 'later') return { x: 0, y: scrolled ? 240 : 1800, width: 300, height: 100 };
      return null;
    });
    const scrollIntoView = jest.fn(async (target: string) => { if (target === 'later') scrolled = true; });
    renderWithTheme(
      <GuideProvider measure={measure as never} settle={NOW}>
        <Screen run={{ guide: 'g', steps: [{ target: 'market', text: 'one' }, { target: 'later', text: 'below the fold' }], labels, scrollIntoView, onEvent: (e) => events.push(e) }} />
      </GuideProvider>,
    );
    await act(async () => { fireEvent.press(screen.getByText('start')); });
    expect(scrollIntoView).not.toHaveBeenCalled(); // step 1 was on screen
    await act(async () => { fireEvent.press(screen.getByTestId('guide-tour-next')); });
    await waitFor(() => expect(screen.getByText('below the fold')).toBeTruthy());
    expect(scrollIntoView).toHaveBeenCalledWith('later');
    expect(hole().top).toBe(240 - 6);
    expect(events.map((e) => e.type)).toEqual(['guide_started', 'guide_step', 'guide_step']);
  });

  it('scrolls to a block that only peeks in at the bottom, and shows it where it is when it cannot be scrolled', async () => {
    const { height } = Dimensions.get('window');
    for (const moves of [true, false]) {
      let scrolled = false;
      const measure = jest.fn(async (node) => (idOf(node) === 'later' ? { x: 0, y: scrolled && moves ? 200 : height - 10, width: 300, height: 400 } : null));
      const scrollIntoView = jest.fn(async () => { scrolled = true; });
      const view = renderWithTheme(<GuideProvider measure={measure as never} settle={NOW}><Screen run={{ guide: 'g', steps: [{ target: 'later', text: 'peeking' }], labels, scrollIntoView }} /></GuideProvider>);
      await act(async () => { fireEvent.press(screen.getByText('start')); });
      await waitFor(() => expect(screen.getByText('peeking')).toBeTruthy());
      expect(scrollIntoView).toHaveBeenCalledTimes(1);
      expect(hole().top).toBe((moves ? 200 : height - 10) - 6);
      view.unmount();
    }
  });

  it('still skips a block that stays off screen after scrollIntoView, and reports the run', async () => {
    const onFinish = jest.fn();
    const measure = jest.fn(async (node) => (idOf(node) === 'market' ? { x: 0, y: 100, width: 300, height: 100 } : { x: 0, y: 2000, width: 300, height: 100 }));
    const scrollIntoView = jest.fn(async () => {});
    renderWithTheme(<GuideProvider measure={measure as never} settle={NOW}><Screen run={{ guide: 'g', steps: [{ target: 'later', text: 'x' }], labels, scrollIntoView, onFinish }} /></GuideProvider>);
    await act(async () => { fireEvent.press(screen.getByText('start')); });
    await waitFor(() => expect(onFinish).toHaveBeenCalledWith('unavailable'));
    expect(scrollIntoView).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId('guide-tour')).toBeNull();
  });

  it('follows the shown block when a target is laid out again', async () => {
    let y = 100;
    const measure = jest.fn(async (node) => (idOf(node) === 'market' ? { x: 0, y, width: 300, height: 100 } : null));
    renderWithTheme(<GuideProvider measure={measure as never} settle={NOW}><Screen run={{ guide: 'g', steps: [{ target: 'market', text: 'one' }], labels }} /></GuideProvider>);
    await act(async () => { fireEvent.press(screen.getByText('start')); });
    expect(hole().top).toBe(94);
    y = 400; // content above grew
    await act(async () => { fireEvent(screen.getByTestId('guide-target-stocks'), 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: 300, height: 400 } } }); });
    expect(hole().top).toBe(394);
    expect(screen.getByText('one')).toBeTruthy(); // same step, no new step event
  });

  it('polls the shown block while active and stops polling when the tour ends', async () => {
    jest.useFakeTimers();
    try {
      let y = 100;
      const measure = jest.fn(async (node) => (idOf(node) === 'market' ? { x: 0, y, width: 300, height: 100 } : null));
      renderWithTheme(<GuideProvider measure={measure as never} settle={{ intervalMs: 0, pollMs: 250 }}><Screen run={{ guide: 'g', steps: [{ target: 'market', text: 'one' }], labels }} /></GuideProvider>);
      await act(async () => { fireEvent.press(screen.getByText('start')); });
      expect(hole().top).toBe(94);
      y = 160;
      await act(async () => { jest.advanceTimersByTime(250); });
      expect(hole().top).toBe(154);
      await act(async () => { fireEvent.press(screen.getByTestId('guide-tour-next')); }); // done
      const after = measure.mock.calls.length;
      await act(async () => { jest.advanceTimersByTime(1000); });
      expect(measure.mock.calls.length).toBe(after);
    } finally {
      jest.useRealTimers();
    }
  });

  it('a stale settle (tour skipped meanwhile) never shows', async () => {
    let release: () => void = () => {};
    const measure = jest.fn((node) => {
      if (idOf(node) === 'stocks') return new Promise<Box>((r) => { release = () => r({ x: 0, y: 300, width: 300, height: 100 }); });
      return Promise.resolve({ x: 0, y: 100, width: 300, height: 100 });
    });
    const events: GuideEvent[] = [];
    renderWithTheme(<GuideProvider measure={measure as never} settle={NOW}><Screen run={{ guide: 'g', steps: [{ target: 'market', text: 'one' }, { target: 'stocks', text: 'two' }], labels, onEvent: (e) => events.push(e) }} /></GuideProvider>);
    await act(async () => { fireEvent.press(screen.getByText('start')); });
    await act(async () => { fireEvent.press(screen.getByTestId('guide-tour-next')); });
    await act(async () => { fireEvent.press(screen.getByTestId('guide-tour-skip')); });
    await act(async () => { release(); });
    expect(screen.queryByText('two')).toBeNull();
    expect(events.map((e) => e.type)).toEqual(['guide_started', 'guide_step', 'guide_skipped']);
  });
});

describe('sameRect', () => {
  it('matches within 1 pt; a missing measurement never matches (not laid out is not settled)', () => {
    const a = { x: 0, y: 100, width: 300, height: 100 };
    expect(sameRect(a, { ...a, y: 100.8 })).toBe(true);
    expect(sameRect(a, { ...a, y: 102 })).toBe(false);
    expect(sameRect(null, null)).toBe(false);
    expect(sameRect(a, null)).toBe(false);
  });
});

