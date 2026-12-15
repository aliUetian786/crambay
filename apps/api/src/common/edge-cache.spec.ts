import { edgeCacheHeader } from './edge-cache';

describe('edgeCacheHeader', () => {
  const opts = { fresh: 30, stale: 600 };

  it('lets the CDN cache anonymous GETs with stale-while-revalidate', () => {
    expect(edgeCacheHeader({ method: 'GET', headers: {} }, opts)).toBe('public, max-age=0, s-maxage=30, stale-while-revalidate=600');
  });

  it('never caches a request that carries a login token', () => {
    expect(edgeCacheHeader({ method: 'GET', headers: { authorization: 'Bearer x' } }, opts)).toBe('private, no-store');
  });

  it('never caches non-GET requests', () => {
    expect(edgeCacheHeader({ method: 'HEAD', headers: {} }, opts)).toBe('private, no-store');
  });
});
