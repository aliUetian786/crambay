'use client';

import { useQuery } from '@tanstack/react-query';
import type { DepartmentDto, FeaturedSubjectDto, SubjectDto, UniversityDto } from '@noteloop/shared';
import { api } from './api';

// Catalog calls go without the login token, so the CDN near the user can answer them (see api.ts).
const STALE = 5 * 60_000;

export const useUniversities = () =>
  useQuery({ queryKey: ['catalog', 'universities'], queryFn: () => api<UniversityDto[]>('/catalog/universities', { anonymous: true }), staleTime: STALE });

export const useDepartments = (universityId?: string) =>
  useQuery({
    queryKey: ['catalog', 'departments', universityId],
    queryFn: () => api<DepartmentDto[]>('/catalog/departments', { query: { universityId }, anonymous: true }),
    enabled: !!universityId,
    staleTime: STALE,
  });

export const useSubjects = (departmentId?: string) =>
  useQuery({
    queryKey: ['catalog', 'subjects', departmentId],
    queryFn: () => api<SubjectDto[]>('/catalog/subjects', { query: { departmentId }, anonymous: true }),
    enabled: !!departmentId,
    staleTime: STALE,
  });

export const useFeaturedSubjects = () =>
  useQuery({ queryKey: ['catalog', 'featured'], queryFn: () => api<FeaturedSubjectDto[]>('/catalog/featured-subjects', { anonymous: true }), staleTime: STALE });

export const useAppConfig = () =>
  useQuery({
    queryKey: ['catalog', 'config'],
    queryFn: () => api<{ defaultPreviewPages: number; maxPreviewPages: number }>('/catalog/config', { anonymous: true }),
    staleTime: STALE,
  });
