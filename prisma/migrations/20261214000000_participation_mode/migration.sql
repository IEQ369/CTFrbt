-- Participation mode per participant: the event has two modalities,
-- in-person (IN_PERSON) and virtual (VIRTUAL). Existing accounts default
-- to VIRTUAL and can be corrected from the admin panel.

-- CreateEnum
CREATE TYPE "ParticipationMode" AS ENUM ('IN_PERSON', 'VIRTUAL');

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "participationMode" "ParticipationMode" NOT NULL DEFAULT 'VIRTUAL';