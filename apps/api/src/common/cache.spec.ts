import { SingleFlight, TtlCache } from './cache';

describe('TtlCache', () => {
  it('serves from cache within the TTL and reloads after it', async () => {
    jest.useFakeTimers();
    const cache = new TtlCache<number>(1000);
    const load = jest.fn().mockResolvedValueOnce(1).mockResolvedValueOnce(2);
    expect(await cache.get('k', load)).toBe(1);
    expect(await cache.get('k', load)).toBe(1);
    expect(load).toHaveBeenCalledTimes(1);
    jest.advanceTimersByTime(1001);
    expect(await cache.get('k', load)).toBe(2);
    jest.useRealTimers();
  });

  it('shares one loader call between concurrent misses', async () => {
    const cache = new TtlCache<number>(1000);
    const load = jest.fn(() => new Promise<number>((r) => setTimeout(() => r(7), 5)));
    const out = await Promise.all([cache.get('k', load), cache.get('k', load), cache.get('k', load)]);
    expect(out).toEqual([7, 7, 7]);
    expect(load).toHaveBeenCalledTimes(1);
  });

  it('does not cache failures', async () => {
    const cache = new TtlCache<number>(1000);
    const load = jest.fn().mockRejectedValueOnce(new Error('boom')).mockResolvedValueOnce(3);
    await expect(cache.get('k', load)).rejects.toThrow('boom');
    expect(await cache.get('k', load)).toBe(3);
  });

  it('invalidates and evicts the least recently used entry', async () => {
    const cache = new TtlCache<string>(1000, 2);
    const load = (v: string) => jest.fn().mockResolvedValue(v);
    await cache.get('a', load('a'));
    await cache.get('b', load('b'));
    await cache.get('a', load('a2')); // touch a -> b is now the oldest
    await cache.get('c', load('c')); // evicts b
    const reloadB = load('b2');
    expect(await cache.get('b', reloadB)).toBe('b2');
    cache.invalidate('a');
    const reloadA = load('a3');
    expect(await cache.get('a', reloadA)).toBe('a3');
  });
});

describe('SingleFlight', () => {
  it('coalesces concurrent calls but never keeps a result', async () => {
    const sf = new SingleFlight<number>();
    let n = 0;
    const load = () => new Promise<number>((r) => setTimeout(() => r(++n), 5));
    const [a, b] = await Promise.all([sf.run('k', load), sf.run('k', load)]);
    expect(a).toBe(1);
    expect(b).toBe(1);
    expect(await sf.run('k', load)).toBe(2);
  });
});
