-- Performance indexes (2026-12-15)

-- Trigram search: Prisma's `contains` + `mode: insensitive` compiles to ILIKE '%text%',
-- which a normal b-tree cannot use. GIN trigram indexes make it an index lookup.
CREATE EXTENSION IF NOT EXISTS pg_trgm;

CREATE INDEX "Note_title_trgm_idx" ON "Note" USING GIN ("title" gin_trgm_ops);
CREATE INDEX "Note_description_trgm_idx" ON "Note" USING GIN ("description" gin_trgm_ops);
CREATE INDEX "Subject_name_trgm_idx" ON "Subject" USING GIN ("name" gin_trgm_ops);
CREATE INDEX "Subject_code_trgm_idx" ON "Subject" USING GIN ("code" gin_trgm_ops);

-- Browse / home feeds: visible notes ordered by newest, and featured first.
-- The new indexes start with the same columns as the old (status, deletedAt) one, so it is redundant.
DROP INDEX "Note_status_deletedAt_idx";
CREATE INDEX "Note_status_deletedAt_createdAt_idx" ON "Note"("status", "deletedAt", "createdAt" DESC);
CREATE INDEX "Note_status_deletedAt_isFeatured_createdAt_idx" ON "Note"("status", "deletedAt", "isFeatured", "createdAt" DESC);

-- Notifications list (newest first per user)
CREATE INDEX "Notification_userId_createdAt_idx" ON "Notification"("userId", "createdAt" DESC);
