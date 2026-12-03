-- Single-row table: importing settings rewrites GameConfig, so the event mode
-- lives apart from it. The row always exists so it can be locked.
CREATE TABLE "EventSettings" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "mode" TEXT NOT NULL DEFAULT 'TEAMS',
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "EventSettings_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "EventSettings_single_row" CHECK ("id" = 1),
    CONSTRAINT "EventSettings_mode" CHECK ("mode" IN ('TEAMS', 'INDIVIDUAL'))
);

INSERT INTO "EventSettings" ("id") VALUES (1);
