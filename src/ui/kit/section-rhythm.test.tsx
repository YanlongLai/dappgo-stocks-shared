import React, { useCallback } from 'react';
import { AppState, StyleSheet, Text, View } from 'react-native';
import { act, fireEvent, screen } from '@testing-library/react-native';
import type { GlossaryEntry } from '../../mobile/guide/explain';
import { createDailySteps } from '../../mobile/guide/daily-steps';
import { memoryStorage } from '../../mobile/storage/memory-storage';
import {
  Card, DailyStepsCard, ExplainProvider, FeatureEntryCard, FeatureSection, GuideProvider, GuideSection, GuideTarget,
  SECTION_BODY_GAP, SECTION_GAP, SECTION_HEADER_GAP, SECTION_ICONS, SectionHeader, SectionHint, SectionStack,
  createUserActionGate, useDailySteps, useGuideTour, useSeenOnScreen, type DailyStepItem, type UserActionGate,
} from './index';
import { renderWithTheme } from './testing';

function flat(testID: string) {
  return StyleSheet.flatten(screen.getByTestId(testID).props.style as never) ?? {};
}

describe('section rhythm constants', () => {
  it('keep the spacing screens had before: header 8, between blocks 12, between sections 12', () => {
    expect(SECTION_HEADER_GAP).toBe(8);
    expect(SECTION_BODY_GAP).toBe(12);
    expect(SECTION_GAP).toBe(12);
  });

  it('SectionHeader, GuideSection and SectionStack all use them', () => {
    renderWithTheme(
      <View>
        <SectionHeader kind="market" title="Alone" testID="alone" />
        <GuideSection header={{ kind: 'market', title: 'Market', testID: 'h' }} testID="sec">
          <Card><Text>a</Text></Card>
        </GuideSection>
      </View>,
    );
    expect(flat('alone').marginBottom).toBe(SECTION_HEADER_GAP);
    expect(flat('h').marginBottom).toBe(SECTION_HEADER_GAP);
    expect(flat('sec').marginBottom).toBe(SECTION_GAP);
    expect(flat('sec-body').gap).toBe(SECTION_BODY_GAP);
  });

  it('SectionStack spaces sections with SECTION_GAP and they drop their own gap; explicit gapBelow and nested sections are kept', () => {
    renderWithTheme(
      <SectionStack testID="stack">
        <GuideSection header={{ kind: 'market', title: 'A' }} testID="a"><Card><Text>a</Text></Card></GuideSection>
        <GuideSection header={{ kind: 'news', title: 'B' }} gapBelow={20} testID="b">
          <GuideSection header={{ kind: 'list', title: 'Inner' }} testID="inner"><Card><Text>i</Text></Card></GuideSection>
        </GuideSection>
      </SectionStack>,
    );
    expect(flat('stack').gap).toBe(SECTION_GAP);
    expect(flat('a').marginBottom).toBe(0);
    expect(flat('b').marginBottom).toBe(20);
    expect(flat('inner').marginBottom).toBe(SECTION_GAP);
  });

  it('SectionHeader trailing sits on the title row', () => {
    renderWithTheme(<SectionHeader kind="today" title="Today" trailing={<Text>1/3</Text>} />);
    expect(screen.getByText('1/3')).toBeTruthy();
    expect(screen.getByText(`icon:${SECTION_ICONS.today}`)).toBeTruthy();
  });
});

// ── 今天 3 步 as a section ────────────────────────────────────────────────────

const labels = { title: 'Today in 3 steps', completed: 'All read today ✓', hide: 'Hide for today', done: 'done' };
const rows = (done: string[] = []): DailyStepItem[] => [
  { id: 'market', title: 'Read today’s market', done: done.includes('market') },
  { id: 'myStocks', title: 'Check my stocks', done: done.includes('myStocks') },
  { id: 'valuation', title: 'Look at valuation', done: done.includes('valuation') },
];

describe('DailyStepsCard section', () => {
  it('icon + title header with n/3 and ✕ on the right, rows in a card below, the section rhythm', () => {
    const onHide = jest.fn();
    renderWithTheme(<DailyStepsCard steps={rows(['market'])} labels={labels} onOpenStep={jest.fn()} onHide={onHide} />);
    expect(screen.getByText(`icon:${SECTION_ICONS.today}`)).toBeTruthy();
    expect(screen.getByRole('header', { name: 'Today in 3 steps' })).toBeTruthy();
    expect(screen.getByTestId('daily-steps-header')).toContainElement(screen.getByTestId('daily-steps-progress'));
    expect(screen.getByTestId('daily-steps-header')).toContainElement(screen.getByTestId('daily-steps-hide'));
    expect(screen.getByTestId('daily-steps-progress')).toHaveTextContent('1/3');
    expect(screen.getByTestId('daily-steps-card')).toContainElement(screen.getByTestId('daily-steps-step-market'));
    expect(flat('daily-steps').marginBottom).toBe(SECTION_GAP);
    expect(flat('daily-steps-header').marginBottom).toBe(SECTION_HEADER_GAP);
    expect(flat('daily-steps-card').marginBottom).toBe(0); // flush in the section body
    fireEvent.press(screen.getByRole('button', { name: 'Hide for today' }));
    expect(onHide).toHaveBeenCalledTimes(1);
  });

  it('all done keeps the header (icon, title, ✕) and folds the card to one row', () => {
    renderWithTheme(<DailyStepsCard steps={rows(['market', 'myStocks', 'valuation'])} labels={labels} onOpenStep={jest.fn()} onHide={jest.fn()} />);
    expect(screen.getByText(`icon:${SECTION_ICONS.today}`)).toBeTruthy();
    expect(screen.getByRole('header', { name: 'Today in 3 steps' })).toBeTruthy();
    expect(screen.getByTestId('daily-steps-card')).toContainElement(screen.getByTestId('daily-steps-completed'));
    expect(screen.getByTestId('daily-steps-completed')).toHaveTextContent('All read today ✓');
    expect(screen.queryByTestId('daily-steps-progress')).toBeNull();
    expect(screen.getByRole('button', { name: 'Hide for today' })).toBeTruthy();
    expect(screen.queryByText('Read today’s market')).toBeNull();
  });

  it('a step tap is reported to the gate before onOpenStep; an empty state is not', () => {
    const gate = createUserActionGate();
    const order: string[] = [];
    const tap = jest.spyOn(gate, 'noteStepTap').mockImplementation((id) => { order.push(`tap:${id}`); });
    const steps = rows().map((r) => (r.id === 'myStocks' ? { ...r, emptyState: { title: 'Add stocks', onPress: jest.fn() } } : r));
    renderWithTheme(<DailyStepsCard steps={steps} labels={labels} onOpenStep={(id) => order.push(`open:${id}`)} onHide={jest.fn()} gate={gate} />);
    fireEvent.press(screen.getByTestId('daily-steps-step-valuation'));
    fireEvent.press(screen.getByText('Add stocks'));
    expect(order).toEqual(['tap:valuation', 'open:valuation']);
    expect(tap).toHaveBeenCalledTimes(1);
  });

  it('is a tour section with an id; the 0.55.0 card stays available with layout="card"', () => {
    const a = renderWithTheme(<GuideProvider><DailyStepsCard id="dashboard.today" steps={rows()} labels={labels} onOpenStep={jest.fn()} onHide={jest.fn()} /></GuideProvider>);
    expect(screen.UNSAFE_getAllByType(GuideTarget).map((t) => [t.props.id, t.props.kind])).toEqual([['dashboard.today', 'section']]);
    a.unmount();
    renderWithTheme(<DailyStepsCard layout="card" steps={rows()} labels={labels} onOpenStep={jest.fn()} onHide={jest.fn()} />);
    expect(screen.queryByText(`icon:${SECTION_ICONS.today}`)).toBeNull();
    expect(screen.queryByTestId('daily-steps-header')).toBeNull();
    expect(flat('daily-steps').marginBottom).toBe(12);
  });
});

// ── Featured entry as a section ────────────────────────────────────────────

describe('FeatureSection', () => {
  const props = { kind: 'valuation' as const, title: 'Valuation', summary: '8 of 25 below range', cta: 'See valuation' };

  it('icon + title in the header, the card keeps the line, summary, CTA and badge; one icon only', () => {
    const onPress = jest.fn();
    const startTrial = jest.fn();
    renderWithTheme(<FeatureSection {...props} onPress={onPress} badge={{ label: 'Free 7 days', onPress: startTrial }} />);
    expect(screen.getByRole('header', { name: 'Valuation' })).toBeTruthy();
    expect(screen.getAllByText(`icon:${SECTION_ICONS.valuation}`)).toHaveLength(1);
    expect(screen.getByTestId('feature-section-header')).toContainElement(screen.getByText(`icon:${SECTION_ICONS.valuation}`));
    expect(screen.getByText('8 of 25 below range')).toBeTruthy();
    expect(flat('feature-section-card').borderLeftWidth).toBe(3);
    expect(flat('feature-section-card').marginBottom).toBe(0);
    expect(flat('feature-section').marginBottom).toBe(SECTION_GAP);
    fireEvent.press(screen.getByRole('button', { name: 'Free 7 days' }));
    expect(startTrial).toHaveBeenCalledTimes(1);
    expect(onPress).not.toHaveBeenCalled();
    fireEvent.press(screen.getByRole('button', { name: 'Valuation, 8 of 25 below range, See valuation' }));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('the inline card is unchanged by default', () => {
    renderWithTheme(<FeatureEntryCard {...props} onPress={jest.fn()} />);
    expect(screen.getByText('Valuation')).toBeTruthy();
    expect(screen.getByText(`icon:${SECTION_ICONS.valuation}`)).toBeTruthy();
    expect(screen.queryByRole('header')).toBeNull();
  });
});

// ── Tick only after a user action ──────────────────────────────────────────

describe('useSeenOnScreen requireUserAction', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());
  const step = async (ms: number) => {
    for (let t = 0; t < ms; t += 250) await act(async () => { jest.advanceTimersByTime(250); });
  };
  type Box = { current: { x: number; y: number; width: number; height: number } };
  const ON = { x: 0, y: 100, width: 300, height: 200 };
  const OFF = { x: 0, y: 2000, width: 300, height: 200 };

  function Block({ box, onSeen, gate }: { box: Box; onSeen: () => void; gate: UserActionGate }) {
    const measure = React.useCallback(async () => box.current, [box]);
    const ref = useSeenOnScreen({ enabled: true, onSeen, measure, requireUserAction: gate, stepId: 'market' });
    return <View ref={ref} collapsable={false}><Text>block</Text></View>;
  }

  it('visible at load with no action: no tick', async () => {
    const onSeen = jest.fn();
    renderWithTheme(<Block box={{ current: ON }} onSeen={onSeen} gate={createUserActionGate()} />);
    await step(5000);
    expect(onSeen).not.toHaveBeenCalled();
  });

  it('a user scroll, then visible for 1 s: tick (the second starts after the scroll)', async () => {
    const onSeen = jest.fn();
    const gate = createUserActionGate();
    const box: Box = { current: ON };
    renderWithTheme(<Block box={box} onSeen={onSeen} gate={gate} />);
    await step(3000);
    box.current = OFF;
    gate.noteUserScroll();
    await step(500);
    box.current = ON;
    await step(750);
    expect(onSeen).not.toHaveBeenCalled();
    await step(500);
    expect(onSeen).toHaveBeenCalledTimes(1);
  });

  it('a block already on screen ticks a full second after the user scroll, not before', async () => {
    const onSeen = jest.fn();
    const gate = createUserActionGate();
    renderWithTheme(<Block box={{ current: ON }} onSeen={onSeen} gate={gate} />);
    await step(3000);
    gate.noteUserScroll();
    await step(750);
    expect(onSeen).not.toHaveBeenCalled();
    await step(500);
    expect(onSeen).toHaveBeenCalledTimes(1);
  });

  it('a step tap, then visible for 1 s: tick; a tap on another step does not count', async () => {
    const onSeen = jest.fn();
    const gate = createUserActionGate();
    const box: Box = { current: OFF };
    renderWithTheme(<Block box={box} onSeen={onSeen} gate={gate} />);
    gate.noteStepTap('valuation');
    box.current = ON; // the app scrolled to another block that is also visible
    await step(3000);
    expect(onSeen).not.toHaveBeenCalled();
    box.current = OFF;
    gate.noteStepTap('market');
    await step(250);
    box.current = ON; // the app's programmatic scroll to this block
    await step(1250);
    expect(onSeen).toHaveBeenCalledTimes(1);
  });

  it('a programmatic scroll alone never ticks', async () => {
    const onSeen = jest.fn();
    const box: Box = { current: OFF };
    renderWithTheme(<Block box={box} onSeen={onSeen} gate={createUserActionGate()} />);
    await step(500);
    box.current = ON; // scrollTo from code: no onScrollBeginDrag, no tap
    await step(5000);
    expect(onSeen).not.toHaveBeenCalled();
  });

  it('reset forgets actions', () => {
    const gate = createUserActionGate();
    gate.noteUserScroll();
    gate.noteStepTap('a');
    expect(gate.armed()).toBe(true);
    gate.reset();
    expect(gate.armed('a')).toBe(false);
    gate.noteStepTap('a');
    expect([gate.armed('a'), gate.armed('b'), gate.armed()]).toEqual([true, false, false]);
  });
});

describe('useDailySteps gate', () => {
  it('one gate per hook, wired to the card; forgotten when the app goes to the background', async () => {
    const controller = createDailySteps({ guide: 'daily3', timeZone: 'America/New_York', storage: memoryStorage(), now: () => Date.parse('2026-12-09T15:00:00Z') });
    let gate: UserActionGate | null = null;
    function Dashboard() {
      const daily = useDailySteps(controller, ['market'], true);
      gate = daily.gate;
      expect(daily.noteUserScroll).toBe(daily.gate.noteUserScroll);
      return <DailyStepsCard steps={[{ id: 'market', title: 'm', done: false }]} labels={labels} onOpenStep={jest.fn()} onHide={jest.fn()} gate={daily.gate} />;
    }
    renderWithTheme(<Dashboard />);
    await act(async () => {});
    const first = gate!;
    fireEvent.press(screen.getByTestId('daily-steps-step-market'));
    expect(first.armed('market')).toBe(true);
    first.noteUserScroll();
    const appState = AppState as unknown as { addEventListener: jest.Mock };
    const listeners = appState.addEventListener.mock.calls.filter(([type]) => type === 'change').map(([, fn]) => fn as (s: string) => void);
    await act(async () => { listeners.forEach((fn) => fn('background')); });
    expect(first.armed('market')).toBe(false);
    expect(gate).toBe(first);
  });
});

// ── Hints wait for the tour ────────────────────────────────────────────────

describe('SectionHint waits for the tour', () => {
  const GLOSSARY: Record<string, GlossaryEntry> = {};
  const explainLabels = { what: 'W', how: 'H', note: 'N', close: 'C', open: '{term}', dismiss: 'Dismiss' };
  function Explain({ children, hintsReady }: { children: React.ReactNode; hintsReady?: boolean }) {
    const lookup = useCallback((id: string) => GLOSSARY[id], []);
    return <ExplainProvider enabled lookup={lookup} labels={explainLabels} hintsReady={hintsReady}>{children}</ExplainProvider>;
  }

  it('hidden while a tour runs, shown after it ends', async () => {
    function Starter() {
      const tour = useGuideTour();
      return <Text onPress={() => tour.start({ guide: 't', steps: [{ target: 'm', text: 'tour step' }], labels: { next: 'N', done: 'D', skip: 'S' } })}>start</Text>;
    }
    renderWithTheme(
      <GuideProvider measure={(async () => ON_BOX) as never} settle={{ intervalMs: 0, pollMs: 0 }}>
        <Explain>
          <GuideTarget id="m" kind="section"><Text>m</Text></GuideTarget>
          <Starter />
          <SectionHint id="dash.market" text="A hint." />
        </Explain>
      </GuideProvider>,
    );
    expect(screen.getByText('A hint.')).toBeTruthy();
    await act(async () => { fireEvent.press(screen.getByText('start')); });
    expect(screen.getByText('tour step')).toBeTruthy();
    expect(screen.queryByText('A hint.')).toBeNull();
    await act(async () => { fireEvent.press(screen.getByTestId('guide-tour-next')); });
    expect(screen.queryByText('tour step')).toBeNull();
    expect(screen.getByText('A hint.')).toBeTruthy();
  });

  it('waits for the screen’s ready and the provider’s hintsReady', () => {
    const cases: Array<[React.ReactElement, boolean]> = [
      [<Explain key="1"><SectionHint id="x" text="A hint." ready={false} /></Explain>, false],
      [<Explain key="2"><SectionHint id="x" text="A hint." ready /></Explain>, true],
      [<Explain key="3" hintsReady={false}><SectionHint id="x" text="A hint." /></Explain>, false],
      [<Explain key="4" hintsReady><SectionHint id="x" text="A hint." /></Explain>, true],
    ];
    for (const [ui, shown] of cases) {
      const view = renderWithTheme(ui);
      expect(screen.queryByText('A hint.') != null).toBe(shown);
      view.unmount();
    }
  });
});

const ON_BOX = { x: 0, y: 100, width: 300, height: 200 };
