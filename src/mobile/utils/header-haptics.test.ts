import { backWithHaptic } from './header-haptics';
import * as haptics from './haptics';

jest.mock('./haptics', () => ({
  lightHaptic: jest.fn().mockResolvedValue(undefined),
}));

const makeRouter = () => ({ back: jest.fn() });

describe('backWithHaptic', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('calls router.back() when the returned function is invoked', () => {
    const router = makeRouter();
    const handler = backWithHaptic(router);
    handler();
    expect(router.back).toHaveBeenCalledTimes(1);
  });

  it('triggers lightHaptic when the returned function is invoked', () => {
    const router = makeRouter();
    const handler = backWithHaptic(router);
    handler();
    expect(haptics.lightHaptic).toHaveBeenCalledTimes(1);
  });
});

describe('backWithHaptic with a home route', () => {
  const stack = (canGoBack: boolean) => ({ back: jest.fn(), replace: jest.fn(), canGoBack: () => canGoBack });

  it('goes back when there is a previous screen', () => {
    const router = stack(true);
    backWithHaptic(router, '/home')();
    expect(router.back).toHaveBeenCalledTimes(1);
    expect(router.replace).not.toHaveBeenCalled();
  });

  it('goes home when the screen was opened first (notification or link)', () => {
    const router = stack(false);
    backWithHaptic(router, '/home')();
    expect(router.replace).toHaveBeenCalledWith('/home');
    expect(router.back).not.toHaveBeenCalled();
  });

  it('still goes back when no home route is given', () => {
    const router = stack(false);
    backWithHaptic(router)();
    expect(router.back).toHaveBeenCalledTimes(1);
  });
});
