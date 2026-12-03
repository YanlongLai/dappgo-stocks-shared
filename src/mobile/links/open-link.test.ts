import { createLinkOpener, opensInApp } from './open-link';

const openBrowserAsync = jest.fn((_url: string, _options: { createTask: false }) => Promise.resolve<unknown>({ type: 'dismiss' }));
const openURL = jest.fn((_url: string) => Promise.resolve<unknown>(true));
const { openLink } = createLinkOpener({ openBrowserAsync, openURL });

describe('openLink', () => {
  beforeEach(() => jest.clearAllMocks());

  it('keeps web pages in the in-app browser', async () => {
    await openLink('https://dappgo.com/privacy');
    expect(openBrowserAsync).toHaveBeenCalledWith('https://dappgo.com/privacy', { createTask: false });
    expect(openURL).not.toHaveBeenCalled();
  });

  it('hands store pages and mail to the OS', async () => {
    await openLink('https://apps.apple.com/app/id6768116546');
    await openLink('https://play.google.com/store/apps/details?id=com.dappgo.usstocksapp');
    await openLink('mailto:admin@dappgo.com?subject=x');
    expect(openBrowserAsync).not.toHaveBeenCalled();
    expect(openURL).toHaveBeenCalledTimes(3);
  });

  it('repeated taps share one open', async () => {
    let close!: (value: unknown) => void;
    openBrowserAsync.mockReturnValueOnce(new Promise((resolve) => { close = resolve; }));
    const first = openLink('https://dappgo.com/a');
    const second = openLink('https://dappgo.com/b');
    expect(openBrowserAsync).toHaveBeenCalledTimes(1);
    close({ type: 'cancel' });
    await Promise.all([first, second]);
  });

  it('classifies URLs', () => {
    expect(opensInApp('https://www.sec.gov/Archives/x')).toBe(true);
    expect(opensInApp('http://example.com:8080/a')).toBe(true);
    expect(opensInApp('itms-apps://apps.apple.com/app/id1')).toBe(false);
    expect(opensInApp('not a url')).toBe(false);
  });
});
