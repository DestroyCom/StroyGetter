-- AlterTable
ALTER TABLE "Video" ADD COLUMN "infoFetchedAt" DATETIME;
ALTER TABLE "Video" ADD COLUMN "infoJson" TEXT;

-- CreateIndex
CREATE INDEX "Video_infoFetchedAt_idx" ON "Video"("infoFetchedAt");
