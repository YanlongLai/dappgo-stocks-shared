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
