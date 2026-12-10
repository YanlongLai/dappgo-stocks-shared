import React from 'react';
import { AppState, Text, View } from 'react-native';
import { act, fireEvent, screen } from '@testing-library/react-native';
import { createDailySteps, type DailyStepsEvent } from '../../mobile/guide/daily-steps';
import { memoryStorage } from '../../mobile/storage/memory-storage';
import { DailyStepsCard, GuideProvider, GuideTarget, isMostlyOnScreen, useDailySteps, useGuideTour, useSeenOnScreen, type DailyStepItem } from './index';
import { renderWithTheme } from './testing';

const labels = { title: 'Today in 3 steps', completed: 'All read today ✓', hide: 'Hide for today', done: 'done' };
const rows = (done: string[] = []): DailyStepItem[] => [
  { id: 'market', title: 'Read today’s market', done: done.includes('market') },
  { id: 'myStocks', title: 'Check my stocks', done: done.includes('myStocks') },
  { id: 'valuation', title: 'Look at valuation', done: done.includes('valuation') },
];

describe('DailyStepsCard', () => {
  it('shows the title, progress and numbered rows; a row opens its step', () => {
    const onOpenStep = jest.fn();
    renderWithTheme(<DailyStepsCard steps={rows(['market'])} labels={labels} onOpenStep={onOpenStep} onHide={jest.fn()} />);
    expect(screen.getByText('Today in 3 steps')).toBeTruthy();
    expect(screen.getByTestId('daily-steps-progress')).toHaveTextContent('1/3');
    expect(screen.getByText('icon:checkmark')).toBeTruthy(); // step 1 ticked
    expect(screen.getByText('2')).toBeTruthy();
    const done = screen.getByRole('button', { name: '1. Read today’s market, done' });
    expect(done.props.accessibilityState).toEqual({ checked: true });
    fireEvent.press(screen.getByRole('button', { name: '3. Look at valuation' }));
    expect(onOpenStep).toHaveBeenCalledWith('valuation');
  });

  it('an empty state replaces a step: its own title and action, never ticked', () => {
    const onOpenStep = jest.fn();
    const addPopular = jest.fn();
    const steps = rows(['myStocks']).map((r) => (r.id === 'myStocks' ? { ...r, emptyState: { title: 'Add a few stocks first', onPress: addPopular } } : r));
    renderWithTheme(<DailyStepsCard steps={steps} labels={{ ...labels, progress: '{done} of {total}' }} onOpenStep={onOpenStep} onHide={jest.fn()} />);
    expect(screen.queryByText('Check my stocks')).toBeNull();
    fireEvent.press(screen.getByText('Add a few stocks first'));
    expect(addPopular).toHaveBeenCalledTimes(1);
    expect(onOpenStep).not.toHaveBeenCalled();
    expect(screen.getByTestId('daily-steps-progress')).toHaveTextContent('0 of 3');
  });

  it('all done folds to one line; ✕ hides', () => {
    const onHide = jest.fn();
    renderWithTheme(<DailyStepsCard steps={rows(['market', 'myStocks', 'valuation'])} labels={labels} onOpenStep={jest.fn()} onHide={onHide} />);
    expect(screen.getByTestId('daily-steps-completed')).toHaveTextContent('All read today ✓');
    expect(screen.queryByText('Read today’s market')).toBeNull();
    fireEvent.press(screen.getByRole('button', { name: 'Hide for today' }));
    expect(onHide).toHaveBeenCalledTimes(1);
  });
});

describe('isMostlyOnScreen', () => {
  it('needs half the block, or half the screen for a tall block', () => {
    expect(isMostlyOnScreen({ x: 0, y: 700, width: 300, height: 200 }, 800)).toBe(true); // 100 of 200
    expect(isMostlyOnScreen({ x: 0, y: 701, width: 300, height: 200 }, 800)).toBe(false);
    expect(isMostlyOnScreen({ x: 0, y: -500, width: 300, height: 2000 }, 800)).toBe(true);
    expect(isMostlyOnScreen({ x: 0, y: 100, width: 300, height: 200 }, 800, { top: 250, bottom: 0 })).toBe(false); // under the header
    expect(isMostlyOnScreen({ x: 0, y: 100, width: 0, height: 200 }, 800)).toBe(false);
  });
});

describe('useSeenOnScreen', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());
  // One poll (250 ms) per act, like frames on a device: each measurement resolves before the next poll.
  const step = async (ms: number) => {
    for (let t = 0; t < ms; t += 250) await act(async () => { jest.advanceTimersByTime(250); });
  };

  function Block({ box, onSeen, enabled = true }: { box: { current: { x: number; y: number; width: number; height: number } | null }; onSeen: () => void; enabled?: boolean }) {
    const measure = React.useCallback(async () => box.current, [box]);
    const ref = useSeenOnScreen({ enabled, onSeen, measure });
    return <View ref={ref} collapsable={false}><Text>block</Text></View>;
  }

  it('fires once after a second on screen, and not before', async () => {
    const box = { current: { x: 0, y: 100, width: 300, height: 200 } };
    const onSeen = jest.fn();
    renderWithTheme(<Block box={box} onSeen={onSeen} />);
    await step(750);
    expect(onSeen).not.toHaveBeenCalled();
    await step(250);
    expect(onSeen).toHaveBeenCalledTimes(1);
    await step(5000);
    expect(onSeen).toHaveBeenCalledTimes(1);
  });

  it('scrolling away restarts the second', async () => {
    const box: { current: { x: number; y: number; width: number; height: number } | null } = { current: { x: 0, y: 100, width: 300, height: 200 } };
    const onSeen = jest.fn();
    renderWithTheme(<Block box={box} onSeen={onSeen} />);
    await step(750);
    box.current = { x: 0, y: 2000, width: 300, height: 200 };
    await step(500);
    box.current = { x: 0, y: 100, width: 300, height: 200 };
    await step(750);
    expect(onSeen).not.toHaveBeenCalled();
    await step(500);
    expect(onSeen).toHaveBeenCalledTimes(1);
  });

  it('never ticks while the app is in the background; time starts over when it is back', async () => {
    const appState = AppState as unknown as { currentState: unknown; addEventListener: jest.Mock };
    const before = appState.currentState;
    appState.currentState = 'background';
    try {
      const box = { current: { x: 0, y: 100, width: 300, height: 200 } };
      const onSeen = jest.fn();
      renderWithTheme(<Block box={box} onSeen={onSeen} />);
      await step(3000);
      expect(onSeen).not.toHaveBeenCalled();
      const change = appState.addEventListener.mock.calls.filter(([type]) => type === 'change').at(-1)![1] as (s: string) => void;
      await act(async () => { change('active'); });
      await step(750);
      expect(onSeen).not.toHaveBeenCalled(); // the second starts when the app is back
      await step(500);
      expect(onSeen).toHaveBeenCalledTimes(1);
    } finally {
      appState.currentState = before;
    }
  });

  it('never ticks while a guide tour overlay is showing', async () => {
    const box = { current: { x: 0, y: 100, width: 300, height: 200 } };
    const onSeen = jest.fn();
    function Starter() {
      const tour = useGuideTour();
      return <Text onPress={() => tour.start({ guide: 't', steps: [{ target: 'm', text: 'tour step' }], labels: { next: 'N', done: 'D', skip: 'S' } })}>start</Text>;
    }
    renderWithTheme(
      <GuideProvider measure={(async () => box.current) as never} settle={{ intervalMs: 0, pollMs: 0 }}>
        <GuideTarget id="m" kind="section"><Text>m</Text></GuideTarget>
        <Starter />
        <Block box={box} onSeen={onSeen} />
      </GuideProvider>,
    );
    await act(async () => { fireEvent.press(screen.getByText('start')); });
    expect(screen.getByText('tour step')).toBeTruthy();
    await step(3000);
    expect(onSeen).not.toHaveBeenCalled();
    await act(async () => { fireEvent.press(screen.getByTestId('guide-tour-next')); }); // done
    await step(1250);
    expect(onSeen).toHaveBeenCalledTimes(1);
  });

  it('does nothing while disabled, uses the latest callback', async () => {
    const box = { current: { x: 0, y: 100, width: 300, height: 200 } };
    const first = jest.fn();
    const second = jest.fn();
    const view = renderWithTheme(<Block box={box} onSeen={first} enabled={false} />);
    await step(3000);
    expect(first).not.toHaveBeenCalled();
    view.rerenderWithTheme(<Block box={box} onSeen={first} />);
    await step(500);
    view.rerenderWithTheme(<Block box={box} onSeen={second} />);
    await step(750);
    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledTimes(1);
  });
});

describe('useDailySteps', () => {
  const STEPS = ['market', 'myStocks', 'valuation'];
  const WED = Date.parse('2026-12-09T15:00:00Z');

  function Dashboard({ controller, enabled = true }: { controller: ReturnType<typeof createDailySteps>; enabled?: boolean }) {
    const daily = useDailySteps(controller, STEPS, enabled);
    if (!daily.view.visible) return <Text>no card</Text>;
    return (
      <DailyStepsCard
        steps={STEPS.map((id) => ({ id, title: id, done: daily.view.done.includes(id) }))}
        labels={labels}
        onOpenStep={(id) => daily.markDone(id)}
        onHide={daily.hide}
      />
    );
  }

  it('loads, starts once, ticks, completes and hides, with one event each', async () => {
    const events: DailyStepsEvent[] = [];
    const storage = memoryStorage();
    const controller = createDailySteps({ guide: 'daily3', timeZone: 'America/New_York', storage, now: () => WED, onEvent: (e) => events.push(e) });
    const view = renderWithTheme(<Dashboard controller={controller} />);
    await act(async () => {});
    expect(screen.getByTestId('daily-steps-progress')).toHaveTextContent('0/3');
    view.rerenderWithTheme(<Dashboard controller={controller} />);
    await act(async () => {});
    for (const id of STEPS) {
      await act(async () => { fireEvent.press(screen.getByTestId(`daily-steps-step-${id}`)); });
    }
    expect(screen.getByText('All read today ✓')).toBeTruthy();
    await act(async () => { fireEvent.press(screen.getByTestId('daily-steps-hide')); });
    expect(screen.getByText('no card')).toBeTruthy();
    expect(events.map((e) => e.type)).toEqual([
      'daily_steps_started', 'daily_step_done', 'daily_step_done', 'daily_step_done', 'daily_steps_completed', 'daily_steps_hidden',
    ]);
  });

  it('rolls to a new day at the market’s midnight while the app stays open', async () => {
    jest.useFakeTimers();
    try {
      let now = Date.parse('2026-12-09T23:00:00Z'); // 18:00 Wednesday in New York
      const controller = createDailySteps({ guide: 'd', timeZone: 'America/New_York', storage: memoryStorage(), now: () => now });
      renderWithTheme(<Dashboard controller={controller} />);
      await act(async () => {});
      await act(async () => { fireEvent.press(screen.getByTestId('daily-steps-step-market')); });
      expect(screen.getByTestId('daily-steps-progress')).toHaveTextContent('1/3');
      now = Date.parse('2026-12-10T05:00:01Z'); // just past midnight Thursday
      await act(async () => { jest.advanceTimersByTime(6 * 3_600_000 + 1000); });
      expect(screen.getByTestId('daily-steps-progress')).toHaveTextContent('0/3');
    } finally {
      jest.useRealTimers();
    }
  });

  it('nothing on a weekend or with the setting off', async () => {
    const sat = createDailySteps({ guide: 'd', timeZone: 'America/New_York', storage: memoryStorage(), now: () => Date.parse('2026-12-12T15:00:00Z') });
    const a = renderWithTheme(<Dashboard controller={sat} />);
    await act(async () => {});
    expect(screen.getByText('no card')).toBeTruthy();
    a.unmount();
    const events: DailyStepsEvent[] = [];
    const wed = createDailySteps({ guide: 'd', timeZone: 'America/New_York', storage: memoryStorage(), now: () => WED, onEvent: (e) => events.push(e) });
    renderWithTheme(<Dashboard controller={wed} enabled={false} />);
    await act(async () => {});
    expect(screen.getByText('no card')).toBeTruthy();
    expect(events).toEqual([]);
  });
});
