import type { Paginated } from '@noteloop/shared';

export const paginate = (page: number, pageSize: number) => ({ skip: (page - 1) * pageSize, take: pageSize });

export const paged = <T>(items: T[], total: number, page: number, pageSize: number): Paginated<T> => ({
  items,
  total,
  page,
  pageSize,
});
