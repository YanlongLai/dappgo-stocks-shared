import { createLinkOpener } from './open-link';

const openBrowser = jest.fn();
const { openNewsArticle } = createLinkOpener({ openBrowserAsync: openBrowser, openURL: jest.fn() });
beforeEach(() => { openBrowser.mockReset(); });

test.each(['opened', 'cancel', 'dismiss'])('native %s is a normal result and leaves the caller usable', async type => {
  openBrowser.mockResolvedValue({ type });
  const url = 'https://publisher.example/story?lang=zh&ref=a%2Fb#analysis';
  await expect(openNewsArticle('  ' + url + '  ')).resolves.toBeUndefined();
  expect(openBrowser).toHaveBeenCalledWith(url, { createTask: false });
  await openNewsArticle('http://publisher.example/next');
  expect(openBrowser).toHaveBeenCalledTimes(2);
});

test.each(['javascript:alert(1)', 'intent://story', 'file:///tmp/story', 'mailto:reader@example.com', 'https://', '/relative/story'])('rejects non-article URL %s before any native presentation', async url => {
  await expect(openNewsArticle(url)).rejects.toThrow();
  expect(openBrowser).not.toHaveBeenCalled();
});

test('concurrent taps open one native view and closing allows the next article', async () => {
  let close!: (value: unknown) => void;
  openBrowser.mockReturnValueOnce(new Promise(resolve => { close = resolve; }));
  const first = openNewsArticle('https://publisher.example/first');
  const duplicate = openNewsArticle('https://publisher.example/first');
  const other = openNewsArticle('https://publisher.example/other');
  expect(openBrowser).toHaveBeenCalledTimes(1);
  close({ type: 'cancel' }); await Promise.all([first, duplicate, other]);
  openBrowser.mockResolvedValue({ type: 'opened' });
  await openNewsArticle('https://publisher.example/other');
  expect(openBrowser).toHaveBeenCalledTimes(2);
});

test('native failure reaches existing localized error handlers and a retry can open normally', async () => {
  openBrowser.mockRejectedValueOnce(new Error('native browser unavailable'));
  await expect(openNewsArticle('https://publisher.example/story')).rejects.toThrow('native browser unavailable');
  openBrowser.mockResolvedValue({ type: 'opened' });
  await expect(openNewsArticle('https://publisher.example/story')).resolves.toBeUndefined();
  expect(openBrowser).toHaveBeenCalledTimes(2);
});

test.each([
  'https://publisher.example/story.html',
  'https://publisher.example/article/123',
  'HTTPS://publisher.example/Story',
])('preserves the exact publisher URL %s without native URL normalization', async url => {
  openBrowser.mockResolvedValue({ type: 'opened' });
  await openNewsArticle(url);
  expect(openBrowser).toHaveBeenCalledWith(url, { createTask: false });
});
