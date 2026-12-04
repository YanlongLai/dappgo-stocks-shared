import { AD_NOTICE_MS, isAdNoticeVisible, showWithAdNotice, subscribeAdNotice } from './ad-notice';

describe('showWithAdNotice', () => {
  it('shows the notice, waits, hides it, then shows the ad', async () => {
    const order: string[] = [];
    const stop = subscribeAdNotice(() => order.push(isAdNoticeVisible() ? 'notice-on' : 'notice-off'));
    const waited: number[] = [];
    const shown = await showWithAdNotice({
      isReadyToShow: () => true,
      showIfEligible: async () => { order.push('ad'); return true; },
    }, async (ms) => { waited.push(ms); order.push('wait'); });
    stop();
    expect(shown).toBe(true);
    expect(waited).toEqual([AD_NOTICE_MS]);
    expect(order).toEqual(['notice-on', 'wait', 'notice-off', 'ad']);
  });

  it('shows nothing when no ad is ready', async () => {
    const showIfEligible = jest.fn(async () => true);
    const wait = jest.fn(async () => {});
    await expect(showWithAdNotice({ isReadyToShow: () => false, showIfEligible }, wait)).resolves.toBe(false);
    await expect(showWithAdNotice({ showIfEligible }, wait)).resolves.toBe(false);
    expect(wait).not.toHaveBeenCalled();
    expect(showIfEligible).not.toHaveBeenCalled();
    expect(isAdNoticeVisible()).toBe(false);
  });

  it('never stacks a second notice while one is showing', async () => {
    let release!: () => void;
    const first = showWithAdNotice({ isReadyToShow: () => true, showIfEligible: async () => true },
      () => new Promise<void>((resolve) => { release = resolve; }));
    const second = jest.fn(async () => true);
    await expect(showWithAdNotice({ isReadyToShow: () => true, showIfEligible: second }, async () => {})).resolves.toBe(false);
    release();
    await expect(first).resolves.toBe(true);
    expect(second).not.toHaveBeenCalled();
  });

  it('hides the notice even if waiting fails', async () => {
    await expect(showWithAdNotice({ isReadyToShow: () => true, showIfEligible: async () => true },
      async () => { throw new Error('timer'); })).rejects.toThrow('timer');
    expect(isAdNoticeVisible()).toBe(false);
  });
});
