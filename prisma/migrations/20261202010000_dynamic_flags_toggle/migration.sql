-- FIX-1.1: toggle de flags dinamicas por equipo

-- AlterTable
ALTER TABLE "Challenge" ADD COLUMN     "dynamicFlags" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "ContainerConfig" ADD COLUMN     "flagContent" TEXT;

-- CreateTable
CREATE TABLE "TeamFlag" (
    "id" TEXT NOT NULL,
    "challengeId" TEXT NOT NULL,
    "teamId" TEXT NOT NULL,
    "flag" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TeamFlag_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "TeamFlag_challengeId_teamId_key" ON "TeamFlag"("challengeId", "teamId");

-- CreateIndex
CREATE INDEX "TeamFlag_flag_idx" ON "TeamFlag"("flag");

-- AddForeignKey
ALTER TABLE "TeamFlag" ADD CONSTRAINT "TeamFlag_challengeId_fkey" FOREIGN KEY ("challengeId") REFERENCES "Challenge"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TeamFlag" ADD CONSTRAINT "TeamFlag_teamId_fkey" FOREIGN KEY ("teamId") REFERENCES "Team"("id") ON DELETE CASCADE ON UPDATE CASCADE;
