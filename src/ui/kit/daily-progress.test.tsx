import React from 'react';
import { AccessibilityInfo, Animated, Platform, Text } from 'react-native';
import { act, fireEvent, screen } from '@testing-library/react-native';
import { createDailySteps } from '../../mobile/guide/daily-steps';
import { createDailyStreak } from '../../mobile/guide/daily-streak';
import { dictionaryText } from '../../mobile/i18n/card-text';
import { createPushOptIn } from '../../mobile/notifications/push-opt-in';
import { createPushPrompt } from '../../mobile/notifications/push-prompt';
import { memoryStorage } from '../../mobile/storage/memory-storage';
import { DailyProgressCard, useDailyStreak, type DailyProgressCardProps } from './DailyProgress';
import { DailyStepsCard, useDailySteps } from './DailySteps';
import { CARD_ZH } from './gallery/card-strings';
import { NotificationCard, PermissionSheetHost } from './Sheets';
import { Toast } from './StatusNotices';
import { renderWithTheme } from './testing';

const text = dictionaryText(CARD_ZH);
const settle = () => act(async () => { jest.advanceTimersByTime(0); });
beforeEach(() => { jest.useFakeTimers(); jest.setSystemTime(new Date('2026-12-09T15:00:00Z')); jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true); jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => undefined); });
afterEach(() => { jest.clearAllTimers(); jest.useRealTimers(); jest.restoreAllMocks(); });

const steps = (done: number) => ['a', 'b', 'c'].map((id, i) => ({ id, title: `Step ${id}`, detail: `why ${id}`, done: i < done }));
const card = (done: number, props: Partial<DailyProgressCardProps> = {}) => <DailyProgressCard steps={steps(done)} onOpenStep={jest.fn()} collapsed={false} onCollapsedChange={jest.fn()} text={text} {...props} />;

describe('DailyProgressCard', () => {
  it('says what is left and opens a step through the gate', async () => {
    const [onOpenStep, noteStepTap] = [jest.fn(), jest.fn()];
    renderWithTheme(card(1, { onOpenStep, gate: { noteStepTap }, minutes: 2, streak: { run: 5, total: 9 } })); await settle();
    expect(screen.getByTestId('daily-steps-summary').props.accessibilityLabel).toBe('1/3, 還剩 2 步, 約 2 分鐘 · 連續 5 天');
    expect(screen.getByTestId('daily-steps-step-a').props.accessibilityLabel).toBe('1. Step a, 已完成');
    fireEvent.press(screen.getByRole('button', { name: '2. Step b, why b' }));
    expect(noteStepTap).toHaveBeenCalledWith('b');
    expect(onOpenStep).toHaveBeenCalledWith('b');
  });

  it('done: the summary names tomorrow’s lesson; after a missed day it says the total, not a loss', async () => {
    renderWithTheme(card(3, { nextLesson: '50 日線', streak: { run: 0, total: 9 } })); await settle();
    expect(screen.getByText('今天重點都看完了')).toBeTruthy();
    expect(screen.getByText('明天：學「50 日線」 · 已完成 9 天')).toBeTruthy();
  });

  it('folds to a bar and back', async () => {
    const onCollapsedChange = jest.fn();
    const view = renderWithTheme(card(2, { onCollapsedChange })); await settle();
    fireEvent.press(screen.getByRole('button', { name: '收成一條' }));
    expect(onCollapsedChange).toHaveBeenLastCalledWith(true);
    view.rerenderWithTheme(card(2, { onCollapsedChange, collapsed: true }));
    expect(screen.queryByText('Step a')).toBeNull();
    const bar = screen.getByRole('button', { name: '今天 3 步, 2/3' });
    expect(bar.props.accessibilityState).toEqual({ expanded: false });
    fireEvent.press(bar);
    expect(onCollapsedChange).toHaveBeenLastCalledWith(false);
  });

  it('an empty state replaces a step and never counts as done', async () => {
    const onPress = jest.fn();
    renderWithTheme(card(0, { steps: [{ id: 'a', title: 'x', done: true, emptyState: { title: 'Add stocks', onPress } }] })); await settle();
    expect(screen.getByText('還剩 1 步')).toBeTruthy();
    fireEvent.press(screen.getByText('Add stocks'));
    expect(onPress).toHaveBeenCalledTimes(1);
  });
});

describe('new and old card over one stored state', () => {
  const IDS = ['a', 'b', 'c'];
  const STORED = JSON.stringify({ day: '2026-12-09', done: ['a', 'b', 'c'], hidden: false, started: true });

  function Dashboard({ on, make }: { on: boolean; make: ReturnType<typeof controllers> }) {
    const daily = useDailySteps(make.steps, IDS, true);
    const progress = useDailyStreak(make.streak, { day: '2026-12-09', completed: daily.loaded && daily.view.completed });
    const items = IDS.map((id) => ({ id, title: `Step ${id}`, done: daily.view.done.includes(id) }));
    if (!daily.view.visible) return <Text>closed</Text>;
    return on
      ? <DailyProgressCard steps={items} onOpenStep={jest.fn()} collapsed={progress.collapsed} onCollapsedChange={progress.setCollapsed} streak={progress.streak} text={text} />
      : <DailyStepsCard steps={items} onOpenStep={jest.fn()} onHide={daily.hide} labels={{ title: 'Old', completed: 'Old done', hide: 'Hide', done: 'done' }} />;
  }
  const controllers = (storage = memoryStorage({ 'dappgo.dailySteps.daily3': STORED })) => ({
    storage, steps: createDailySteps({ guide: 'daily3', timeZone: 'America/New_York', storage }), streak: createDailyStreak({ guide: 'daily3', storage }),
  });

  it('counts a day finished on 2.0.8 once; switching off shows the 2.0.8 card with the same progress', async () => {
    const make = controllers();
    const view = renderWithTheme(<Dashboard on make={make} />);
    await settle(); await settle();
    expect(screen.getByText('今天重點都看完了')).toBeTruthy();
    expect(screen.getByText('已完成 1 天')).toBeTruthy();
    fireEvent.press(screen.getByTestId('daily-steps-collapse'));
    await settle();
    expect(screen.getByTestId('daily-steps-slim')).toBeTruthy();
    view.rerenderWithTheme(<Dashboard on={false} make={make} />); await settle();
    expect(screen.getByText('Old done')).toBeTruthy();
    expect(make.storage.data.get('dappgo.dailySteps.daily3')).toBe(STORED);
    expect(JSON.parse(make.storage.data.get('dappgo.dailyStreak.daily3')!)).toEqual({ last: '2026-12-09', run: 1, total: 1, collapsed: true });
  });
});

describe('PermissionSheet through push-opt-in', () => {
  const setup = () => {
    const prompt = createPushPrompt();
    const register = jest.fn().mockResolvedValue('registered');
    const optIn = createPushOptIn({
      storage: () => { const m = memoryStorage(); return { getItem: async (k) => (await m.getItem(k)) ?? null, setItem: async (k, v) => { await m.setItem(k, v); } }; },
      isNative: () => true, permission: async () => ({ status: 'undetermined' }), register, ask: prompt.ask, onPermission: jest.fn(), onSwitch: jest.fn(), ready: () => true, watch: [],
    });
    renderWithTheme(<PermissionSheetHost prompt={prompt} text={text} example={{ appName: 'DappGo', title: 'NVDA', body: 'above its average' }} facts={[{ label: 'Daily', value: 'one' }]} />);
    return { optIn, register };
  };

  it('shows the example first; the system prompt comes after the sheet is gone', async () => {
    const { optIn, register } = setup();
    expect(screen.queryByTestId('permission-sheet')).toBeNull();
    await act(async () => { await optIn.offer(); });
    expect(screen.getByTestId('permission-sheet-example').props.accessibilityLabel).toBe('通知範例: DappGo, NVDA, above its average');
    expect(register).not.toHaveBeenCalled();
    fireEvent.press(screen.getByText('好，通知我'));
    expect(screen.queryByTestId('permission-sheet')).toBeNull();
    expect(register).not.toHaveBeenCalled();
    await act(async () => { jest.runOnlyPendingTimers(); });
    expect(register).toHaveBeenCalledWith(expect.objectContaining({ prompt: true, enable: true }));
  });

  it('"not now" asks the system nothing', async () => {
    const { optIn, register } = setup();
    await act(async () => { await optIn.offer(); });
    fireEvent.press(screen.getByText('先不要'));
    await act(async () => { jest.runOnlyPendingTimers(); });
    expect(screen.queryByTestId('permission-sheet')).toBeNull();
    expect(register).not.toHaveBeenCalled();
  });
});

describe('Toast with an action', () => {
  it('stays 5 s, keeps its button reachable, and undo closes it', async () => {
    const [onPress, onHide] = [jest.fn(), jest.fn()];
    const toast = (key: string) => <Toast key={key} visible label="Added 4" action={{ label: 'Undo', onPress }} onHide={onHide} />;
    const view = renderWithTheme(toast('1')); await settle();
    act(() => { jest.advanceTimersByTime(4900); });
    expect(screen.getByTestId('kit-toast').props.accessible).toBeFalsy();
    fireEvent.press(screen.getByRole('button', { name: 'Undo' }));
    expect([onPress, onHide].map((f) => f.mock.calls.length)).toEqual([1, 1]);
    expect(screen.queryByTestId('kit-toast')).toBeNull();
    view.rerenderWithTheme(toast('2')); await settle();
    act(() => { jest.advanceTimersByTime(5100); });
    expect(screen.queryByTestId('kit-toast')).toBeNull();
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('fades in once and is not restarted by a new render', async () => {
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
    const timing = jest.spyOn(Animated, 'timing');
    const toast = () => <Toast visible label="Added" action={{ label: 'Undo', onPress: jest.fn() }} />;
    const view = renderWithTheme(toast()); await settle();
    view.rerenderWithTheme(toast()); await settle();
    expect(timing.mock.calls.map(([, config]) => config.toValue)).toEqual([1]);
    act(() => { jest.advanceTimersByTime(1000); });
    expect(screen.getByTestId('kit-toast')).toHaveStyle({ opacity: 1 });
  });

  it('is read out on iOS, which has no live regions', async () => {
    expect(Platform.OS).toBe('ios');
    renderWithTheme(<Toast visible label="Added" action={{ label: 'Undo', onPress: jest.fn() }} />); await settle();
    expect(AccessibilityInfo.announceForAccessibility).toHaveBeenCalledWith('Added');
  });
});

describe('NotificationCard', () => {
  const setup = () => {
    let visible = true;
    const listeners = new Set<() => void>();
    const hide = async () => { visible = false; listeners.forEach((l) => l()); };
    const card = {
      getSnapshot: () => visible, subscribe: (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; },
      dismiss: jest.fn(hide), enable: jest.fn(async () => { await hide(); return 'granted' as const; }),
    };
    renderWithTheme(<NotificationCard card={card} text={text} example={{ appName: 'DappGo', title: 'NVDA', body: 'above its average' }} />);
    return card;
  };

  it('shows the example on the page; ✕ closes it and nothing is asked', async () => {
    const card = setup();
    expect(screen.getByTestId('notification-card-example').props.accessibilityLabel).toContain('NVDA');
    await act(async () => { fireEvent.press(screen.getByRole('button', { name: '關掉這張卡' })); });
    expect(card.dismiss).toHaveBeenCalledTimes(1);
    expect(card.enable).not.toHaveBeenCalled();
    expect(screen.queryByTestId('notification-card')).toBeNull();
  });

  it('the button leads to the system question', async () => {
    const card = setup();
    await act(async () => { fireEvent.press(screen.getByText('好，通知我')); });
    expect(card.enable).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId('notification-card')).toBeNull();
  });
});
