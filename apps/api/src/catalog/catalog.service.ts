import { BadRequestException, Injectable } from '@nestjs/common';
import type { FeaturedSubjectDto } from '@noteloop/shared';
import { TtlCache } from '../common/cache';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class CatalogService {
  // The catalog changes only when an admin edits it, so lists are cached (and dropped on every admin edit).
  private readonly lists = new TtlCache<any>(60_000, 300) // eslint-disable-line @typescript-eslint/no-explicit-any;
  private readonly featured = new TtlCache<FeaturedSubjectDto[]>(60_000, 4);

  constructor(private readonly prisma: PrismaService) {}

  /** Admin catalog edits call this so the next read sees the change at once (on this instance). */
  invalidate() {
    this.lists.invalidate();
    this.featured.invalidate();
  }

  universities() {
    return this.lists.get('u', () =>
      this.prisma.university.findMany({ orderBy: { name: 'asc' }, select: { id: true, name: true, emailDomains: true } }),
    );
  }

  departments(universityId?: string) {
    return this.lists.get(`d:${universityId ?? ''}`, () =>
      this.prisma.department.findMany({
        where: universityId ? { universityId } : undefined,
        orderBy: { name: 'asc' },
        select: { id: true, name: true, universityId: true },
      }),
    );
  }

  subjects(departmentId?: string) {
    return this.lists.get(`s:${departmentId ?? ''}`, () =>
      this.prisma.subject.findMany({
        where: departmentId ? { departmentId } : undefined,
        orderBy: { name: 'asc' },
        select: { id: true, name: true, code: true, departmentId: true },
      }),
    );
  }

  /** Subjects with the most approved notes (home page "featured subjects"). */
  featuredSubjects(limit = 8): Promise<FeaturedSubjectDto[]> {
    return this.featured.get(String(limit), () => this.loadFeaturedSubjects(limit));
  }

  private async loadFeaturedSubjects(limit: number): Promise<FeaturedSubjectDto[]> {
    const groups = await this.prisma.note.groupBy({
      by: ['subjectId'],
      where: { status: 'APPROVED', deletedAt: null },
      _count: { _all: true },
      orderBy: { _count: { subjectId: 'desc' } },
      take: limit,
    });
    const subjects = await this.prisma.subject.findMany({
      where: { id: { in: groups.map((g) => g.subjectId) } },
      include: { department: { include: { university: true } } },
    });
    const byId = new Map(subjects.map((s) => [s.id, s]));
    return groups
      .map((g) => {
        const s = byId.get(g.subjectId);
        if (!s) return null;
        return {
          id: s.id,
          name: s.name,
          code: s.code,
          departmentId: s.departmentId,
          noteCount: g._count._all,
          departmentName: s.department.name,
          universityName: s.department.university.name,
        };
      })
      .filter((x): x is FeaturedSubjectDto => !!x);
  }

  /**
   * Validates that department belongs to university and every subject belongs to the department.
   * Used by sign-up, profile edits and note uploads so the hierarchy can't be faked by the client.
   */
  async assertHierarchy(universityId: string, departmentId: string, subjectIds: string[]) {
    const dept = await this.prisma.department.findUnique({ where: { id: departmentId } });
    if (!dept || dept.universityId !== universityId) {
      throw new BadRequestException({ statusCode: 400, message: 'Department does not belong to the selected university', errors: { departmentId: ['Invalid department'] } });
    }
    if (subjectIds.length) {
      const count = await this.prisma.subject.count({ where: { id: { in: subjectIds }, departmentId } });
      if (count !== new Set(subjectIds).size) {
        throw new BadRequestException({ statusCode: 400, message: 'One or more subjects are not in the selected department', errors: { subjectIds: ['Invalid subject'] } });
      }
    }
  }
}
