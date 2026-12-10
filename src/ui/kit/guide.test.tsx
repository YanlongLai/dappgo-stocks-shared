import React from 'react';
import { Text } from 'react-native';
import { act, fireEvent, screen } from '@testing-library/react-native';
import type { GuideEvent } from '../../mobile/guide/guide-state';
import { GuideProvider, GuideTarget, SECTION_ICONS, WelcomePager, useGuideTour, type GuideTourRun } from './index';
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
    expect(screen.getByText(`icon:${SECTION_ICONS.market}`)).toBeTruthy();
    expect(screen.getByText('Not investment advice.')).toBeTruthy();
    fireEvent.press(screen.getByTestId('welcome-primary')); // Next
    fireEvent.press(screen.getByTestId('welcome-primary')); // Next
    expect(screen.getByText('Pick a few stocks')).toBeTruthy();
    expect(screen.queryByTestId('welcome-skip')).toBeNull(); // no skip on the last page
    fireEvent.press(screen.getByTestId('welcome-primary'));
    expect(onFinish).toHaveBeenCalledWith('primary');
    expect(events.map((e) => e.type)).toEqual(['guide_started', 'guide_step', 'guide_step', 'guide_completed']);
  });

  it('can be skipped from the first page, and the secondary action ends it too', () => {
    const onFinish = jest.fn();
    const { rerenderWithTheme } = renderWithTheme(<WelcomePager guide="welcome" pages={pages} labels={labels} onFinish={onFinish} />);
    fireEvent.press(screen.getByRole('button', { name: 'Skip' }));
    expect(onFinish).toHaveBeenLastCalledWith('skipped');
    rerenderWithTheme(<WelcomePager guide="welcome2" pages={pages.slice(0, 1)} labels={labels} onFinish={onFinish} />);
    fireEvent.press(screen.getByTestId('welcome-secondary'));
    expect(onFinish).toHaveBeenLastCalledWith('secondary');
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
    </>
  );
}

function renderTour(run: GuideTourRun) {
  const measure = jest.fn(async (node: { props?: { testID?: string } }) => {
    const id = String(node?.props?.testID ?? '').replace('guide-target-', '');
    return boxes[id] ?? null;
  });
  // GuideTarget registers the host View; the test measure reads its testID.
  const utils = renderWithTheme(<GuideProvider measure={measure as never}><Screen run={run} /></GuideProvider>);
  return { ...utils, measure };
}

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

  it('a tour whose targets are all off screen ends at once without showing', async () => {
    const onFinish = jest.fn();
    renderTour({ guide: 'x', steps: [{ target: 'hidden', text: 'nothing' }], labels: tourLabels, onFinish });
    await act(async () => { fireEvent.press(screen.getByText('start')); });
    expect(screen.queryByTestId('guide-tour')).toBeNull();
    expect(onFinish).toHaveBeenCalledWith('completed');
  });

  it('outside a provider, start does nothing', () => {
    function Lonely() {
      const tour = useGuideTour();
      return <Text onPress={() => tour.start({ guide: 'x', steps: [{ target: 'a', text: 't' }], labels: tourLabels })}>go</Text>;
    }
    renderWithTheme(<Lonely />);
    fireEvent.press(screen.getByText('go'));
    expect(screen.queryByTestId('guide-tour')).toBeNull();
  });
});
