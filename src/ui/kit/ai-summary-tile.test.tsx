import React, { useEffect } from 'react';
import { resetRewardUnlocksForTests } from './useRewardUnlock';
import { AccessibilityInfo, Text } from 'react-native';
import { act, fireEvent } from '@testing-library/react-native';
import { AiSummaryTile, estimateReadMinutes, type AiSummaryTileProps } from './AiSummaryTile';
import { renderWithTheme } from './testing';

const mockUnmount = jest.fn();
const onRevealed = jest.fn();
const request = jest.fn<boolean | Promise<boolean>, [any]>(() => true);
let offersAd = false;
const openSheet = jest.fn();

function Body({ text }: { text: string }) {
  useEffect(() => () => mockUnmount(), []);
  return <Text>{text}</Text>;
}

type P = Partial<AiSummaryTileProps> & { content: string };
function tile(props: P) {
  return (
    <AiSummaryTile
      language="en"
      reveal={{ offersAd: () => offersAd, request, onRevealed }}
      removeAds={() => ({ label: 'Remove ads forever', open: () => openSheet('ai_summary') })}
      removeAdsLink={<Text testID="remove-ads-link" onPress={() => openSheet('ai_summary')}>Remove ads</Text>}
      footer={<Text>language note</Text>}
      renderBody={(text) => <Body text={text} />}
      {...props}
    />
  );
}

const content = 'The AI body must stay private until the slide is complete.';
const layout = (width: number, height = 72) => ({ nativeEvent: { layout: { x: 0, y: 0, width, height } } });

beforeEach(() => {
  resetRewardUnlocksForTests();
  jest.useFakeTimers();
  offersAd = false;
  mockUnmount.mockClear(); onRevealed.mockClear(); openSheet.mockClear();
  request.mockReset().mockReturnValue(true);
  jest.spyOn(require('react-native'), 'useWindowDimensions').mockReturnValue({ width: 390, height: 844, scale: 3, fontScale: 1 });
  jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
  jest.spyOn(AccessibilityInfo, 'addEventListener').mockReturnValue({ remove: jest.fn() } as any);
  jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => {});
});
afterEach(() => { jest.clearAllTimers(); jest.useRealTimers(); jest.restoreAllMocks(); });

async function ready() { await act(async () => {}); }
function tap(view: ReturnType<typeof renderWithTheme>) {
  act(() => { fireEvent.press(view.getByTestId('ai-summary-unlock')); jest.runAllTimers(); });
}

it('keeps a revealed card open while Dynamic Type remeasures its text', async () => {
  const errors = jest.spyOn(console, 'error').mockImplementation(() => {});
  const view = renderWithTheme(tile({ content, disclaimer: 'Test disclaimer' })); await ready();
  tap(view);
  expect(view.getByText(content)).toBeTruthy();
  (require('react-native').useWindowDimensions as jest.Mock).mockReturnValue({ width: 390, height: 844, scale: 3, fontScale: 1.79 });
  view.rerenderWithTheme(tile({ content, disclaimer: 'Test disclaimer' }));
  fireEvent(view.getByTestId('ai-summary-paper-body'), 'layout', layout(240, 900));
  act(() => { jest.runAllTimers(); });
  expect(view.getByText(content)).toBeTruthy();
  expect(view.getByText('Test disclaimer')).toBeTruthy();
  expect(errors.mock.calls.filter(args => args.some(value => typeof value === 'string' && value.includes('same key')))).toEqual([]);
  expect(view.queryByTestId('ai-summary-slider')).toBeNull();
  expect(view.getByRole('button', { name: 'Fold AI summary' })).toBeTruthy();
  expect(onRevealed).toHaveBeenCalledTimes(1);
});

it('shows one tile with a single explicit button; nothing reveals before the tap', async () => {
  const view = renderWithTheme(tile({ content, identity: 'AAPL' })); await ready();
  expect(view.queryByText(content)).toBeNull();
  expect(view.getByText('AI summary')).toBeTruthy();
  expect(view.getByText('Show summary')).toBeTruthy();
  expect(view.getByText('language note')).toBeTruthy();
  act(() => { jest.advanceTimersByTime(60_000); });
  expect(view.queryByText(content)).toBeNull();
  expect(onRevealed).not.toHaveBeenCalled();
  tap(view);
  expect(request.mock.calls[0][0]).toMatchObject({ optedIn: false, title: 'Reveal AI summary', removeAds: 'Remove ads forever' });
  expect(view.getByText(content)).toBeTruthy();
  expect(onRevealed).toHaveBeenCalledTimes(1);
});

it('says "Watch ad to unlock" when a rewarded ad is ready and passes that opt-in on the tap only', async () => {
  offersAd = true;
  const view = renderWithTheme(tile({ content })); await ready();
  expect(view.getByText('Watch ad to unlock')).toBeTruthy();
  expect(request).not.toHaveBeenCalled();
  tap(view);
  expect(request).toHaveBeenCalledTimes(1);
  expect(request.mock.calls[0][0]).toMatchObject({ optedIn: true });
});

it('rechecks a late rewarded ad a bounded number of times', async () => {
  const check = jest.fn(() => false);
  const view = renderWithTheme(tile({ content, reveal: { offersAd: check, request } })); await ready();
  act(() => { jest.advanceTimersByTime(10 * 60_000); });
  expect(check).toHaveBeenCalledTimes(30);
  expect(view.getByText('Show summary')).toBeTruthy();
});

it('offers the remove-ads choice in the prompt only when the app allows purchases', async () => {
  const view = renderWithTheme(tile({ content, removeAds: () => null })); await ready();
  tap(view);
  expect(request.mock.calls[0][0].removeAds).toBeUndefined();
});

it('folds back and requires another tap, and closes immediately for new content or language', async () => {
  const view = renderWithTheme(tile({ content, identity: 'AAPL' })); await ready(); tap(view);
  fireEvent.press(view.getByLabelText('Fold AI summary')); act(() => { jest.runAllTimers(); });
  expect(view.queryByText(content)).toBeNull(); tap(view);
  view.rerenderWithTheme(tile({ content: 'New analysis', identity: 'AAPL' }));
  expect(view.queryByText('New analysis')).toBeNull(); tap(view);
  view.rerenderWithTheme(tile({ content: 'New analysis', identity: 'AAPL', language: 'zh-Hant' }));
  expect(view.queryByText('New analysis')).toBeNull();
});

it('shows the remove-ads link under the tile only while the button offers an ad', async () => {
  const idle = renderWithTheme(tile({ content })); await ready();
  expect(idle.queryByTestId('remove-ads-link')).toBeNull();
  idle.unmount();
  offersAd = true;
  const view = renderWithTheme(tile({ content })); await ready();
  fireEvent.press(view.getByTestId('remove-ads-link'));
  expect(openSheet).toHaveBeenCalledWith('ai_summary');
});

it('supports the assistive reveal action and reduced motion', async () => {
  jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(true);
  const view = renderWithTheme(tile({ content })); await ready();
  fireEvent(view.getByTestId('ai-summary-slider'), 'accessibilityAction', { nativeEvent: { actionName: 'activate' } });
  act(() => { jest.runAllTimers(); });
  expect(view.getByText(content)).toBeTruthy();
  expect(AccessibilityInfo.announceForAccessibility).toHaveBeenCalledWith('Summary revealed');
});

it('an unlock lasts until the app closes: after a fold or a new page it opens again without an ad and counts once', async () => {
  const view = renderWithTheme(tile({ content })); await ready();
  tap(view); expect(onRevealed).toHaveBeenCalledTimes(1);
  fireEvent(view.getByTestId('ai-summary-paper-body'), 'layout', layout(840, 300));
  view.rerenderWithTheme(tile({ content }));
  expect(onRevealed).toHaveBeenCalledTimes(1);
  fireEvent.press(view.getByRole('button', { name: 'Fold AI summary' }));
  act(() => { jest.runAllTimers(); });
  offersAd = true;
  expect(view.queryByText('Watch ad to unlock')).toBeNull();
  tap(view);
  expect(view.getByText(content)).toBeTruthy();
  view.unmount();
  const later = renderWithTheme(tile({ content })); await ready();
  expect(later.queryByText('Watch ad to unlock')).toBeNull();
  tap(later);
  expect(later.getByText(content)).toBeTruthy();
  expect(request).toHaveBeenCalledTimes(1);
  expect(onRevealed).toHaveBeenCalledTimes(1);
});

it('keeps the paper closed after a cancelled reward and allows a fresh deliberate retry', async () => {
  let finish!: (allowed: boolean) => void;
  request.mockReturnValueOnce(new Promise(resolve => { finish = resolve; }));
  const view = renderWithTheme(tile({ content })); await ready(); tap(view);
  expect(view.queryByText(content)).toBeNull(); expect(onRevealed).not.toHaveBeenCalled();
  await act(async () => { finish(false); }); act(() => { jest.runAllTimers(); });
  expect(view.queryByText(content)).toBeNull(); expect(onRevealed).not.toHaveBeenCalled();
  tap(view); expect(view.getByText(content)).toBeTruthy(); expect(onRevealed).toHaveBeenCalledTimes(1);
});

it('a second tap while awaiting a reward keeps one offer and reveals once', async () => {
  let finish!: (allowed: boolean) => void;
  request.mockReturnValueOnce(new Promise(resolve => { finish = resolve; }));
  const view = renderWithTheme(tile({ content })); await ready(); tap(view);
  fireEvent(view.getByTestId('ai-summary-slider'), 'accessibilityAction', { nativeEvent: { actionName: 'activate' } });
  act(() => { jest.runAllTimers(); }); expect(request).toHaveBeenCalledTimes(1);
  await act(async () => { finish(true); });
  expect(view.getByText(content)).toBeTruthy(); expect(onRevealed).toHaveBeenCalledTimes(1);
});

it('an old rewarded completion cannot reveal changed content or language', async () => {
  let finish!: (allowed: boolean) => void;
  request.mockReturnValueOnce(new Promise(resolve => { finish = resolve; }));
  const view = renderWithTheme(tile({ content, identity: 'AAPL' })); await ready(); tap(view);
  expect(request.mock.calls[0][0]).toMatchObject({ watch: 'Watch ad', cancel: 'Not now' });
  view.rerenderWithTheme(tile({ content: 'New analysis', identity: 'INTC', language: 'zh-Hant' }));
  expect(request.mock.calls[0][0].isCurrent()).toBe(false);
  await act(async () => { finish(true); });
  expect(view.queryByText('New analysis')).toBeNull(); expect(onRevealed).not.toHaveBeenCalled(); tap(view);
  expect(view.getByText('New analysis')).toBeTruthy();
});

it('shows the empty message and no button without a summary', async () => {
  const view = renderWithTheme(tile({ content: '  ', emptyMessage: 'Nothing yet' })); await ready();
  expect(view.getByText('Nothing yet')).toBeTruthy();
  expect(view.queryByTestId('ai-summary-unlock')).toBeNull();
  expect(view.queryByText('language note')).toBeNull();
});

describe('estimateReadMinutes', () => {
  it('rounds CJK and Latin text to at least one minute', () => {
    expect(estimateReadMinutes('短')).toBe(1);
    expect(estimateReadMinutes('字'.repeat(1200))).toBe(3);
    expect(estimateReadMinutes(Array(400).fill('word').join(' '))).toBe(2);
  });
});

describe('重點 (Chinese key points)', () => {
  const zh = '今日台股史詩級反彈，加權指數暴漲8.99%收40122點，半導體、光電、航運領漲。黃仁勳回歸引爆AI慶祝行情，權值股集體漲停。但外資連七日賣超近三千億，三大法人合計賣超千億，價量法人嚴重背離。技術面多空訊號交織，後市關鍵在訂單能見度與籌碼消化。';

  it('opens Chinese text on up to three points; the whole text is one tap further', async () => {
    const view = renderWithTheme(tile({ content: zh, language: 'zh-Hant' })); await ready();
    expect(view.queryByTestId('ai-key-points')).toBeNull();
    tap(view);
    expect(view.getByTestId('ai-key-points')).toBeTruthy();
    expect(view.getByText('今日台股史詩級反彈，加權指數暴漲8.99%收40122點，半導體、光電、航運領漲')).toBeTruthy();
    expect(view.queryByText(zh)).toBeNull();
    act(() => { fireEvent.press(view.getByTestId('ai-full-text-toggle')); });
    expect(view.getByText(zh)).toBeTruthy();
    act(() => { fireEvent.press(view.getByTestId('ai-full-text-toggle')); });
    expect(view.queryByText(zh)).toBeNull();
  });

  it('uses the points the caller passes', async () => {
    const view = renderWithTheme(tile({ content: zh, language: 'zh-Hant', keyPoints: ['101 檔中 90 漲、9 跌'] })); await ready();
    tap(view);
    expect(view.getByText('101 檔中 90 漲、9 跌')).toBeTruthy();
    expect(view.queryByTestId('ai-key-points-1')).toBeNull();
  });

  it('keeps the whole text for English and for short Chinese notes', async () => {
    const english = renderWithTheme(tile({ content, keyPoints: ['不該出現'] })); await ready();
    tap(english);
    expect(english.queryByTestId('ai-key-points')).toBeNull();
    expect(english.getByText(content)).toBeTruthy();
    english.unmount();
    const short = '黃仁勳回歸推股價漲停至2230元，但外資賣超5.1萬張。';
    const note = renderWithTheme(tile({ content: short, language: 'zh-Hant' })); await ready();
    tap(note);
    expect(note.queryByTestId('ai-key-points')).toBeNull();
    expect(note.getByText(short)).toBeTruthy();
  });
});
