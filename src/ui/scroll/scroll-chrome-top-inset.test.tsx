import { act, renderHook } from '@testing-library/react-native';
import { useScrollChrome } from './ScrollChrome';

function scrollEvent(y: number) {
  return { nativeEvent: { contentOffset: { x: 0, y }, layoutMeasurement: { width: 390, height: 800 }, contentSize: { width: 390, height: 4000 } } } as never;
}

describe('useScrollChrome scrollToTop', () => {
  it('goes to y = 0 by default', () => {
    const { result } = renderHook(() => useScrollChrome());
    const scrollTo = jest.fn();
    result.current.ref.current = { scrollTo };
    act(() => { result.current.onScroll(scrollEvent(600)); });
    act(() => { result.current.scrollToTop(); });
    expect(scrollTo).toHaveBeenLastCalledWith({ y: 0, animated: true });
  });

  it('goes to the resting top (-topInset) when iOS adds a top inset', () => {
    const { result } = renderHook(() => useScrollChrome({ topInset: 62 }));
    const scrollTo = jest.fn();
    result.current.ref.current = { scrollTo };
    act(() => { result.current.onScroll(scrollEvent(600)); });
    act(() => { result.current.scrollToTop(); });
    expect(scrollTo).toHaveBeenLastCalledWith({ y: -62, animated: true });
  });

  it('allows a target below 0 only on the way to that top', () => {
    jest.useFakeTimers();
    const { result } = renderHook(() => useScrollChrome({ topInset: 62 }));
    result.current.ref.current = { scrollTo: jest.fn() };
    act(() => { result.current.onScroll(scrollEvent(600)); });
    expect(result.current.toInsetTop).toBe(false);
    act(() => { result.current.scrollToTop(); });
    expect(result.current.toInsetTop).toBe(true);
    act(() => { jest.advanceTimersByTime(800); });
    expect(result.current.toInsetTop).toBe(false);
    jest.useRealTimers();
  });
});
