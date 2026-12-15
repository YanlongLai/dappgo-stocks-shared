import React, { useSyncExternalStore } from 'react';
import { Text } from 'react-native';
import { act, render, screen } from '@testing-library/react-native';
import { memoryStorage } from '../storage/memory-storage';
import { createRemoteFeatures, FEATURES_STORAGE_KEY } from './feature-controller';

const doc = (enabled: boolean) => ({ schema: 1, features: { home: { enabled } } });

it('works with useSyncExternalStore: hydrates, stays, and follows a shutdown', async () => {
  const storage = memoryStorage({ [FEATURES_STORAGE_KEY]: JSON.stringify({ data: doc(true), fetchedAt: 1 }) });
  const features = createRemoteFeatures({
    url: 'https://example.test/features.json', version: '2.1.0', getStorage: () => storage,
    fetcher: (async () => ({ ok: true, text: async () => JSON.stringify(doc(false)) })) as unknown as typeof fetch,
    features: { home: { default: false, killSwitch: true } },
  });
  function Home() {
    return <Text>{useSyncExternalStore(features.subscribe, () => features.isEnabled('home')) ? 'new' : 'old'}</Text>;
  }
  render(<Home />);
  expect(screen.getByText('old')).toBeTruthy();
  await act(() => features.ready());
  expect(screen.getByText('new')).toBeTruthy();
  await act(() => features.refresh());
  expect(screen.getByText('old')).toBeTruthy();
});
