-- CreateTable
CREATE TABLE "Listener" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "questions" TEXT[],
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "Listener_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ListenerRun" (
    "id" TEXT NOT NULL,
    "listenerId" TEXT NOT NULL,
    "day" TEXT NOT NULL,
    "searchedAt" TIMESTAMP(3),
    "finishedAt" TIMESTAMP(3),
    "error" TEXT,
    "unavailable" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ListenerRun_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ListenerItem" (
    "id" TEXT NOT NULL,
    "listenerId" TEXT NOT NULL,
    "runId" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "snippet" TEXT NOT NULL,
    "score" INTEGER,
    "idea" TEXT,
    "usedAt" TIMESTAMP(3),
    "dismissedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ListenerItem_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Listener_organizationId_idx" ON "Listener"("organizationId");

-- CreateIndex
CREATE UNIQUE INDEX "ListenerRun_listenerId_day_key" ON "ListenerRun"("listenerId", "day");

-- CreateIndex
CREATE INDEX "ListenerItem_runId_idx" ON "ListenerItem"("runId");

-- CreateIndex
CREATE UNIQUE INDEX "ListenerItem_listenerId_url_key" ON "ListenerItem"("listenerId", "url");

-- AddForeignKey
ALTER TABLE "Listener" ADD CONSTRAINT "Listener_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ListenerRun" ADD CONSTRAINT "ListenerRun_listenerId_fkey" FOREIGN KEY ("listenerId") REFERENCES "Listener"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ListenerItem" ADD CONSTRAINT "ListenerItem_listenerId_fkey" FOREIGN KEY ("listenerId") REFERENCES "Listener"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ListenerItem" ADD CONSTRAINT "ListenerItem_runId_fkey" FOREIGN KEY ("runId") REFERENCES "ListenerRun"("id") ON DELETE CASCADE ON UPDATE CASCADE;
