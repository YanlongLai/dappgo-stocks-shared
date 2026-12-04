import React, { useEffect } from 'react';
import { act, fireEvent, render } from '@testing-library/react-native';
import { Animated, Text } from 'react-native';
import { AppStartupSurface as KitSurface, type AppStartupSurfaceProps } from './AppStartupSurface';

let mockReduceMotion = false;
jest.mock('./useReduceMotion', () => ({ useReduceMotion: () => mockReduceMotion }));
const SplashScreen = { hideAsync: jest.fn(async () => {}) };
type Props = Omit<AppStartupSurfaceProps, 'backgroundColor' | 'icon' | 'appName' | 'hideSplash'>;
/** The app-supplied parts, as each app's wrapper passes them. */
function AppStartupSurface(props: Props) {
  return <KitSurface {...props} backgroundColor="#0d1117" icon={{ uri: 'icon.png' }} appName="DappGo Test" hideSplash={SplashScreen.hideAsync} />;
}
let frames: Map<number, FrameRequestCallback>;
let nextFrame: number;
let finishFade: ((result: { finished: boolean }) => void) | undefined;
let timing: jest.SpyInstance;
const layout = { nativeEvent: { layout: { x: 0, y: 0, width: 390, height: 844 } } };
const frame = async () => {
  await act(async () => {
    const pending = Array.from(frames.values()); frames.clear();
    pending.forEach((callback) => callback(0));
    await Promise.resolve();
  });
};
beforeEach(() => {
  mockReduceMotion = false; frames = new Map(); nextFrame = 0; finishFade = undefined;
  jest.clearAllMocks();
  jest.spyOn(global, 'requestAnimationFrame').mockImplementation((callback) => { frames.set(++nextFrame, callback); return nextFrame; });
  jest.spyOn(global, 'cancelAnimationFrame').mockImplementation((id) => { frames.delete(id); });
  timing = jest.spyOn(Animated, 'timing').mockImplementation(() => ({
    start: (callback) => { finishFade = callback; }, stop: jest.fn(), reset: jest.fn(),
  }));
});
afterEach(() => { jest.restoreAllMocks(); });

it('paints an opaque surface before handing off to the native ad and never mounts main content early', async () => {
  const ready = jest.fn(); const mounted = jest.fn();
  function Main() { useEffect(mounted, []); return <Text>Main</Text>; }
  const view = render(<AppStartupSurface ready={false} loadingLabel="Loading" onSurfaceReady={ready}><Main /></AppStartupSurface>);
  expect(mounted).not.toHaveBeenCalled();
  expect(SplashScreen.hideAsync).not.toHaveBeenCalled();
  fireEvent(view.getByTestId('app-startup-cover'), 'layout', layout);
  await frame(); expect(SplashScreen.hideAsync).not.toHaveBeenCalled();
  await frame(); expect(SplashScreen.hideAsync).toHaveBeenCalledTimes(1);
  expect(ready).not.toHaveBeenCalled();
  await frame(); expect(ready).toHaveBeenCalledTimes(1);
  expect(mounted).not.toHaveBeenCalled();
  view.rerender(<AppStartupSurface ready loadingLabel="Loading" onSurfaceReady={ready}><Main /></AppStartupSurface>);
  expect(mounted).toHaveBeenCalledTimes(1);
  expect(view.getByTestId('app-startup-content', { includeHiddenElements: true }).props.pointerEvents).toBe('none');
  expect(timing).not.toHaveBeenCalled();
  fireEvent(view.getByTestId('app-startup-content', { includeHiddenElements: true }), 'layout', layout);
  await frame(); expect(timing).not.toHaveBeenCalled();
  await frame(); expect(timing).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ duration: 200, useNativeDriver: true }));
  act(() => finishFade?.({ finished: true }));
  expect(view.queryByTestId('app-startup-cover')).toBeNull();
  expect(view.getByTestId('app-startup-content', { includeHiddenElements: true }).props.pointerEvents).toBe('auto');
  view.rerender(<AppStartupSurface ready loadingLabel="載入中" contentKey="/dashboard" onSurfaceReady={ready}><Main /></AppStartupSurface>);
  fireEvent(view.getByTestId('app-startup-content', { includeHiddenElements: true }), 'layout', { nativeEvent: { layout: { width: 844, height: 390 } } });
  await frame(); await frame();
  expect(mounted).toHaveBeenCalledTimes(1);
  expect(ready).toHaveBeenCalledTimes(1);
  expect(timing).toHaveBeenCalledTimes(1);
});

it('respects reduced motion when revealing content', async () => {
  mockReduceMotion = true;
  const view = render(<AppStartupSurface ready loadingLabel="Loading"><Text>Main</Text></AppStartupSurface>);
  fireEvent(view.getByTestId('app-startup-content', { includeHiddenElements: true }), 'layout', layout);
  await frame(); await frame();
  expect(timing).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ duration: 0 }));
});

it('reports content ready only after the startup cover has finished revealing it', async () => {
  const contentReady = jest.fn();
  const content = <AppStartupSurface ready loadingLabel="Loading" onContentReady={contentReady}><Text>Main</Text></AppStartupSurface>;
  const view = render(content);
  expect(contentReady).not.toHaveBeenCalled();
  fireEvent(view.getByTestId('app-startup-content', { includeHiddenElements: true }), 'layout', layout);
  await frame(); await frame();
  expect(contentReady).not.toHaveBeenCalled();
  act(() => finishFade?.({ finished: true }));
  expect(contentReady).toHaveBeenCalledTimes(1);
  view.rerender(content);
  expect(contentReady).toHaveBeenCalledTimes(1);
});

it('cancels the native-ad handoff if the launch surface unmounts before paint', async () => {
  const ready = jest.fn();
  const view = render(<AppStartupSurface ready={false} loadingLabel="Loading" onSurfaceReady={ready} />);
  fireEvent(view.getByTestId('app-startup-cover'), 'layout', layout);
  await frame(); view.unmount(); await frame(); await frame();
  expect(SplashScreen.hideAsync).not.toHaveBeenCalled(); expect(ready).not.toHaveBeenCalled();
});

it('paints the app name, icon and splash colour on the cover', () => {
  const view = render(<AppStartupSurface ready={false} loadingLabel="Loading" />);
  expect(view.getByText('DappGo Test')).toBeTruthy();
  expect(view.getByLabelText('Loading')).toBeTruthy();
  expect(view.getByTestId('app-startup-cover').props.style).toMatchObject({ backgroundColor: '#0d1117' });
});
