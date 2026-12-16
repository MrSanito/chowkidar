-- CreateEnum
CREATE TYPE "ChannelType" AS ENUM ('facebook', 'instagram', 'story');

-- CreateEnum
CREATE TYPE "ChannelStatus" AS ENUM ('off', 'pending', 'posted', 'failed');

-- CreateEnum
CREATE TYPE "ActivityType" AS ENUM ('upload', 'post', 'schedule', 'edit', 'delete', 'restore', 'page', 'settings');

-- AlterEnum
BEGIN;
CREATE TYPE "PostStatus_new" AS ENUM ('draft', 'uploading', 'ready', 'scheduled', 'posting', 'posted', 'partial', 'failed');
ALTER TABLE "public"."Post" ALTER COLUMN "status" DROP DEFAULT;
ALTER TABLE "Post" ALTER COLUMN "status" TYPE "PostStatus_new" USING ("status"::text::"PostStatus_new");
ALTER TYPE "PostStatus" RENAME TO "PostStatus_old";
ALTER TYPE "PostStatus_new" RENAME TO "PostStatus";
DROP TYPE "public"."PostStatus_old";
ALTER TABLE "Post" ALTER COLUMN "status" SET DEFAULT 'ready';
COMMIT;

-- DropForeignKey
ALTER TABLE "PostTarget" DROP CONSTRAINT "PostTarget_pageId_fkey";

-- DropForeignKey
ALTER TABLE "PostTarget" DROP CONSTRAINT "PostTarget_postId_fkey";

-- DropIndex
DROP INDEX "Post_userId_createdAt_idx";

-- AlterTable
ALTER TABLE "Page" ADD COLUMN     "archived" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "note" TEXT;

-- AlterTable
ALTER TABLE "Post" DROP COLUMN "text",
ADD COLUMN     "album" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "caption" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "deletedAt" TIMESTAMP(3),
ADD COLUMN     "location" TEXT,
ADD COLUMN     "pageId" TEXT NOT NULL,
ADD COLUMN     "peopleTags" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "takenOn" DATE NOT NULL,
ALTER COLUMN "status" SET DEFAULT 'ready';

-- DropTable
DROP TABLE "PostTarget";

-- DropEnum
DROP TYPE "Platform";

-- DropEnum
DROP TYPE "TargetStatus";

-- CreateTable
CREATE TABLE "PostChannel" (
    "id" TEXT NOT NULL,
    "postId" TEXT NOT NULL,
    "pageId" TEXT,
    "channel" "ChannelType" NOT NULL,
    "status" "ChannelStatus" NOT NULL DEFAULT 'off',
    "externalId" TEXT,
    "error" TEXT,
    "postedAt" TIMESTAMP(3),

    CONSTRAINT "PostChannel_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ActivityLog" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "type" "ActivityType" NOT NULL,
    "postId" TEXT,
    "pageId" TEXT,
    "message" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ActivityLog_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "PostChannel_pageId_idx" ON "PostChannel"("pageId");

-- CreateIndex
CREATE UNIQUE INDEX "PostChannel_postId_channel_key" ON "PostChannel"("postId", "channel");

-- CreateIndex
CREATE INDEX "ActivityLog_userId_createdAt_idx" ON "ActivityLog"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "ActivityLog_postId_idx" ON "ActivityLog"("postId");

-- CreateIndex
CREATE INDEX "ActivityLog_pageId_idx" ON "ActivityLog"("pageId");

-- CreateIndex
CREATE INDEX "Page_userId_archived_idx" ON "Page"("userId", "archived");

-- CreateIndex
CREATE INDEX "Post_userId_takenOn_deletedAt_idx" ON "Post"("userId", "takenOn", "deletedAt");

-- CreateIndex
CREATE INDEX "Post_pageId_deletedAt_idx" ON "Post"("pageId", "deletedAt");

-- AddForeignKey
ALTER TABLE "Post" ADD CONSTRAINT "Post_pageId_fkey" FOREIGN KEY ("pageId") REFERENCES "Page"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PostChannel" ADD CONSTRAINT "PostChannel_postId_fkey" FOREIGN KEY ("postId") REFERENCES "Post"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PostChannel" ADD CONSTRAINT "PostChannel_pageId_fkey" FOREIGN KEY ("pageId") REFERENCES "Page"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ActivityLog" ADD CONSTRAINT "ActivityLog_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ActivityLog" ADD CONSTRAINT "ActivityLog_postId_fkey" FOREIGN KEY ("postId") REFERENCES "Post"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ActivityLog" ADD CONSTRAINT "ActivityLog_pageId_fkey" FOREIGN KEY ("pageId") REFERENCES "Page"("id") ON DELETE SET NULL ON UPDATE CASCADE;
