'use client';

import { useQuery } from '@tanstack/react-query';
import type { DepartmentDto, FeaturedSubjectDto, SubjectDto, UniversityDto } from '@nootloop/shared';
import { api } from './api';

const STALE = 5 * 60_000;

export const useUniversities = () =>
  useQuery({ queryKey: ['catalog', 'universities'], queryFn: () => api<UniversityDto[]>('/catalog/universities'), staleTime: STALE });

export const useDepartments = (universityId?: string) =>
  useQuery({
    queryKey: ['catalog', 'departments', universityId],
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

export const useAppConfig = () =>
  useQuery({
    queryKey: ['catalog', 'config'],
    queryFn: () => api<{ defaultPreviewPages: number; maxPreviewPages: number }>('/catalog/config'),
    staleTime: STALE,
  });
