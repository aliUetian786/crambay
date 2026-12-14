import { useQuery } from '@tanstack/react-query';
import type { DepartmentDto, FeaturedSubjectDto, SubjectDto, UniversityDto } from '@noteloop/shared';
import type { ZodTypeAny, z } from 'zod';
import { api, ApiError } from './api';

const STALE = 5 * 60_000;

export const useUniversities = () =>
  useQuery({ queryKey: ['catalog', 'unis'], queryFn: () => api<UniversityDto[]>('/catalog/universities'), staleTime: STALE });
export const useDepartments = (universityId?: string) =>
  useQuery({
    queryKey: ['catalog', 'depts', universityId],
    queryFn: () => api<DepartmentDto[]>('/catalog/departments', { query: { universityId } }),
    enabled: !!universityId,
    staleTime: STALE,
  });
export const useSubjects = (departmentId?: string) =>
  useQuery({
    queryKey: ['catalog', 'subjects', departmentId],
    queryFn: () => api<SubjectDto[]>('/catalog/subjects', { query: { departmentId } }),
    enabled: !!departmentId,
    staleTime: STALE,
  });
export const useFeaturedSubjects = () =>
  useQuery({ queryKey: ['catalog', 'featured'], queryFn: () => api<FeaturedSubjectDto[]>('/catalog/featured-subjects'), staleTime: STALE });

export type FieldErrors = Record<string, string | undefined>;

export function validate<T extends ZodTypeAny>(schema: T, data: unknown): { data?: z.infer<T>; errors: FieldErrors } {
  const r = schema.safeParse(data);
  if (r.success) return { data: r.data, errors: {} };
  const errors: FieldErrors = {};
  for (const i of r.error.issues) errors[String(i.path[0] ?? '_')] ??= i.message;
  return { errors };
}

export const serverErrors = (e: unknown): FieldErrors =>
  e instanceof ApiError && e.errors ? Object.fromEntries(Object.entries(e.errors).map(([k, v]) => [k, v[0]])) : {};
