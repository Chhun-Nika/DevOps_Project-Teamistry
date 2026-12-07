BEGIN;

CREATE TYPE "TaskPriority" AS ENUM ('LOW', 'MEDIUM', 'HIGH');
ALTER TABLE "Task" ADD COLUMN "priority" "TaskPriority" NOT NULL DEFAULT 'MEDIUM';

-- Keep the original Done status IDs so existing tasks retain their status.
WITH legacy_boards AS (
  SELECT "teamId"
  FROM "BoardStatus"
  GROUP BY "teamId"
  HAVING COUNT(*) = 3 AND COUNT(*) FILTER (WHERE "deletedAt" IS NULL AND (
    ("name" = 'TODO' AND "position" = 1) OR
    ("name" = 'IN_PROGRESS' AND "position" = 2) OR
    ("name" = 'DONE' AND "position" = 3)
  )) = 3
), moved_done AS (
  UPDATE "BoardStatus" AS status
  SET "position" = 4, "updatedAt" = NOW()
  FROM legacy_boards
  WHERE status."teamId" = legacy_boards."teamId" AND status."name" = 'DONE'
  RETURNING status."teamId"
)
INSERT INTO "BoardStatus" ("id", "teamId", "name", "position", "updatedAt")
SELECT gen_random_uuid(), "teamId", 'IN_REVIEW', 3, NOW() FROM moved_done;

COMMIT;
