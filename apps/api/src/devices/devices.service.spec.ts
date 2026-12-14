process.env.DATABASE_URL ??= 'postgresql://test@localhost/test';
process.env.JWT_ACCESS_SECRET ??= 'x'.repeat(40);
process.env.FILE_TOKEN_SECRET ??= 'y'.repeat(40);

import { HttpException } from '@nestjs/common';
import { describeUserAgent, DevicesService } from './devices.service';

interface Row {
  id: string;
  userId: string;
  deviceKey: string;
  name: string;
  createdAt: Date;
  lastSeenAt: Date;
  revokedAt: Date | null;
}

/** Just enough of Prisma for DevicesService, kept in memory. */
function fakePrisma() {
  let seq = 0;
  const rows: Row[] = [];
  const match = (r: Row, w: Record<string, unknown> = {}) =>
    (w.userId === undefined || r.userId === w.userId) &&
    (w.id === undefined || r.id === w.id) &&
    (!('revokedAt' in w) || (w.revokedAt === null ? r.revokedAt === null : true)) &&
    (!(w.lastSeenAt as { gt?: Date } | undefined)?.gt || r.lastSeenAt > (w.lastSeenAt as { gt: Date }).gt);
  const device = {
    findUnique: async ({ where }: { where: { id?: string; userId_deviceKey?: { userId: string; deviceKey: string } } }) =>
      rows.find((r) => (where.id ? r.id === where.id : r.userId === where.userId_deviceKey!.userId && r.deviceKey === where.userId_deviceKey!.deviceKey)) ?? null,
    findFirst: async ({ where }: { where: Record<string, unknown> }) =>
      rows.filter((r) => match(r, where)).sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())[0] ?? null,
    findMany: async ({ where }: { where: Record<string, unknown> }) => rows.filter((r) => match(r, where)),
    count: async ({ where }: { where: Record<string, unknown> }) => rows.filter((r) => match(r, where)).length,
    create: async ({ data }: { data: Omit<Row, 'id' | 'revokedAt'> }) => {
      const row = { id: `d${++seq}`, revokedAt: null, ...data };
      rows.push(row);
      return row;
    },
    update: async ({ where, data }: { where: { id: string }; data: Partial<Row> }) => Object.assign(rows.find((r) => r.id === where.id)!, data),
    updateMany: async ({ where, data }: { where: Record<string, unknown>; data: Partial<Row> }) => {
      const hit = rows.filter((r) => match(r, where));
      hit.forEach((r) => Object.assign(r, data));
      return { count: hit.length };
    },
    deleteMany: async ({ where }: { where: { userId: string } }) => {
      for (let i = rows.length - 1; i >= 0; i--) if (rows[i].userId === where.userId) rows.splice(i, 1);
      return { count: 0 };
    },
  };
  const prisma = {
    device,
    refreshToken: { deleteMany: async () => ({ count: 0 }) },
    $queryRaw: async () => [],
    $transaction: async (arg: unknown) => (typeof arg === 'function' ? (arg as (tx: unknown) => unknown)(prisma) : Promise.all(arg as Promise<unknown>[])),
  };
  return prisma;
}

const HOUR = 60 * 60 * 1000;
const buyer = { id: 'u1', role: 'BUYER' as const };
const dev = (n: number) => ({ key: `device-key-number-${n}`, name: `Device ${n}` });

async function code(p: Promise<unknown>): Promise<string | undefined> {
  try {
    await p;
    return undefined;
  } catch (e) {
    return ((e as HttpException).getResponse() as { code?: string }).code;
  }
}

describe('DevicesService (max 2 devices at once, no waiting period)', () => {
  let svc: DevicesService;
  let now: number;
  const at = (ms: number) => jest.setSystemTime((now = ms));

  beforeEach(() => {
    jest.useFakeTimers();
    at(Date.parse('2026-12-11T10:00:00Z'));
    svc = new DevicesService(fakePrisma() as never);
  });
  afterEach(() => jest.useRealTimers());

  it('lets the first two devices in right away and refuses a third', async () => {
    const a = await svc.bind(buyer, dev(1));
    const b = await svc.bind(buyer, dev(2));
    expect(a).not.toEqual(b);
    expect(await code(svc.bind(buyer, dev(3)))).toBe('DEVICE_LIMIT');
    // the same two devices keep working
    expect(await svc.bind(buyer, dev(1))).toBe(a);
  });

  it('after signing out one device, any brand-new device can sign in immediately, again and again', async () => {
    await svc.bind(buyer, dev(1));
    const second = await svc.bind(buyer, dev(2));
    await svc.release(second!);

    const third = await svc.bind(buyer, dev(3)); // no waiting
    expect(third).toBeTruthy();
    expect(await code(svc.bind(buyer, dev(4)))).toBe('DEVICE_LIMIT'); // still max 2 at once

    await svc.release(third!);
    expect(await svc.bind(buyer, dev(4))).toBeTruthy(); // next swap, also immediate
  });

  it('a device used before can sign back in, but still needs a free slot', async () => {
    const a = await svc.bind(buyer, dev(1));
    await svc.bind(buyer, dev(2));
    await svc.release(a!);
    expect(await svc.bind(buyer, dev(1))).toBe(a); // came back immediately
    expect(await code(svc.bind(buyer, dev(3)))).toBe('DEVICE_LIMIT');
  });

  it('lists the signed-in devices and the limit', async () => {
    await svc.bind(buyer, dev(1));
    await svc.bind(buyer, dev(2));
    const list = await svc.list(buyer.id, null);
    expect(list.max).toBe(2);
    expect(list.devices).toHaveLength(2);
    expect(list).not.toHaveProperty('newDeviceAllowedAt');
  });

  it('admin reset frees every slot', async () => {
    await svc.bind(buyer, dev(1));
    await svc.bind(buyer, dev(2));
    await svc.reset(buyer.id);
    expect(await svc.bind(buyer, dev(3))).toBeTruthy();
    expect(await svc.bind(buyer, dev(4))).toBeTruthy();
  });

  it('devices unused for longer than a session lasts free their slot', async () => {
    await svc.bind(buyer, dev(1));
    await svc.bind(buyer, dev(2));
    at(now + 31 * 24 * HOUR); // refresh tokens last 30 days by default
    expect(await svc.bind(buyer, dev(3))).toBeTruthy();
  });

  it('admins have no device limit; clients without a device id are told to update', async () => {
    expect(await svc.bind({ id: 'a', role: 'ADMIN' }, {})).toBeNull();
    expect(await code(svc.bind(buyer, {}))).toBe('DEVICE_ID_MISSING');
  });

  it('names devices from the user agent', () => {
    expect(describeUserAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/130.0 Safari/537.36')).toBe('Chrome on Windows');
    expect(describeUserAgent('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Version/17.0 Mobile Safari/604.1')).toBe('Safari on iPhone');
  });
});
