import { memoryStorage } from '../storage/memory-storage';
import { createReviewPrompt } from './review-prompt';
import { createReviewPromptStore } from './review-store';
import {
  getReviewSession, markReviewFullscreenAd, markReviewPaywallShown, markReviewSessionContentView, markReviewSessionError,
} from './review-session';

const mockLog = jest.fn();
const mockRequest = jest.fn().mockResolvedValue(undefined);
const mockAvailable = jest.fn().mockResolvedValue(true);
const mockPurchase = { purchaseStatus: 'idle' };
const app = { foreground: true, modalOpen: false };

const storage = memoryStorage();
const useReviewPromptStore = createReviewPromptStore(() => storage);
const { maybeRequestReview, recordReviewAppOpen, recordReviewContentView, resetReviewPromptState } = createReviewPrompt({
  store: useReviewPromptStore,
  purchaseStatus: () => mockPurchase.purchaseStatus,
  isForeground: () => app.foreground,
  isModalOpen: () => app.modalOpen,
  isStoreReviewAvailable: () => mockAvailable(),
  requestStoreReview: () => mockRequest(),
  logRequested: (...a) => mockLog(...a),
});

const DAY = 24 * 60 * 60 * 1000;
const T0 = new Date(2026, 10, 1, 12).getTime();

function seedEligible(over: Partial<ReturnType<typeof useReviewPromptStore.getState>> = {}) {
  useReviewPromptStore.setState({ daysActive: 3, contentViews: 5, requestCount: 0, lastRequestAt: 0, ...over });
  while (getReviewSession().contentViews < 2) markReviewSessionContentView();
}

beforeEach(async () => {
  await useReviewPromptStore.persist.rehydrate();
  resetReviewPromptState();
  jest.clearAllMocks();
  mockAvailable.mockResolvedValue(true);
  mockPurchase.purchaseStatus = 'idle';
  app.modalOpen = false;
  app.foreground = true;
});

describe('maybeRequestReview', () => {
  it('requests once, persists counters and emits the event with params', async () => {
    seedEligible();
    expect(await maybeRequestReview({ now: T0 })).toBe(true);
    expect(mockRequest).toHaveBeenCalledTimes(1);
    expect(mockLog).toHaveBeenCalledWith(1, 3);
    expect(useReviewPromptStore.getState()).toMatchObject({ requestCount: 1, lastRequestAt: T0 });
    // 120-day cooldown now blocks a second call.
    expect(await maybeRequestReview({ now: T0 + 1000 })).toBe(false);
    expect(mockRequest).toHaveBeenCalledTimes(1);
  });

  it('does nothing and emits no event when not eligible', async () => {
    seedEligible({ contentViews: 4 });
    expect(await maybeRequestReview({ now: T0 })).toBe(false);
    expect(mockRequest).not.toHaveBeenCalled();
    expect(mockLog).not.toHaveBeenCalled();
  });

  it('does not count a request when the native prompt is unavailable (web / no action)', async () => {
    seedEligible();
    mockAvailable.mockResolvedValue(false);
    expect(await maybeRequestReview({ now: T0 })).toBe(false);
    expect(useReviewPromptStore.getState().requestCount).toBe(0);
    expect(mockLog).not.toHaveBeenCalled();
  });

  it('is suppressed by session error, recent ad, purchase flow, background and modal', async () => {
    seedEligible();
    markReviewSessionError();
    expect(await maybeRequestReview({ now: T0 })).toBe(false);
    resetReviewPromptState(); seedEligible();

    markReviewFullscreenAd(Date.now() - 1000);
    expect(await maybeRequestReview()).toBe(false);
    resetReviewPromptState(); seedEligible();

    mockPurchase.purchaseStatus = 'restoring';
    expect(await maybeRequestReview()).toBe(false);
    mockPurchase.purchaseStatus = 'idle';
    // Just out of the purchase flow: still quiet.
    expect(await maybeRequestReview()).toBe(false);
    resetReviewPromptState(); seedEligible();

    app.foreground = false;
    expect(await maybeRequestReview()).toBe(false);
    app.foreground = true;

    expect(await maybeRequestReview({ modalOpen: true })).toBe(false);
    app.modalOpen = true;
    expect(await maybeRequestReview()).toBe(false);
    expect(mockRequest).not.toHaveBeenCalled();
  });

  it('waits for 2 content views in this session and never follows the purchase sheet', async () => {
    useReviewPromptStore.setState({ daysActive: 3, contentViews: 5, requestCount: 0, lastRequestAt: 0 });
    recordReviewContentView();
    expect(await maybeRequestReview({ now: T0 })).toBe(false);
    recordReviewContentView();
    markReviewPaywallShown();
    expect(await maybeRequestReview({ now: T0 })).toBe(false);
    expect(mockRequest).not.toHaveBeenCalled();
    resetReviewPromptState(); seedEligible();
    expect(await maybeRequestReview({ now: T0 })).toBe(true);
  });

  it('stops after 3 requests, each 120+ days apart', async () => {
    seedEligible();
    let now = T0;
    for (let i = 1; i <= 3; i++) {
      expect(await maybeRequestReview({ now })).toBe(true);
      expect(await maybeRequestReview({ now: now + 119 * DAY })).toBe(false);
      now += 120 * DAY;
    }
    expect(mockRequest).toHaveBeenCalledTimes(3);
    expect(await maybeRequestReview({ now: now + 1000 * DAY })).toBe(false);
  });
});

describe('counters', () => {
  it('counts distinct local days, not opens', () => {
    recordReviewAppOpen(T0);
    recordReviewAppOpen(T0 + 3_600_000);
    recordReviewAppOpen(T0 + DAY);
    expect(useReviewPromptStore.getState().daysActive).toBe(2);
  });

  it('counts content views and reset clears everything', () => {
    recordReviewContentView();
    recordReviewContentView();
    expect(useReviewPromptStore.getState().contentViews).toBe(2);
    resetReviewPromptState();
    expect(useReviewPromptStore.getState()).toMatchObject({ contentViews: 0, daysActive: 0, requestCount: 0, lastRequestAt: 0 });
  });
});

describe('hydration', () => {
  it('waits for persisted counters before counting', () => {
    let release!: (value: string | null) => void;
    const storage = { getItem: () => new Promise<string | null>((resolve) => { release = resolve; }), setItem: jest.fn(), removeItem: jest.fn() };
    const store = createReviewPromptStore(() => storage);
    const prompt = createReviewPrompt({
      store, purchaseStatus: () => 'idle', isForeground: () => true, isModalOpen: () => false,
      isStoreReviewAvailable: async () => true, requestStoreReview: async () => undefined, logRequested: () => undefined,
    });
    prompt.recordReviewContentView();
    expect(store.getState().contentViews).toBe(0);
    release(JSON.stringify({ version: 1, state: { daysActive: 1, contentViews: 4, requestCount: 0, lastRequestAt: 0, lastActiveDay: '' } }));
    return new Promise<void>((done) => setTimeout(() => { expect(store.getState().contentViews).toBe(5); done(); }, 0));
  });
});
