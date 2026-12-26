-- CreateTable
CREATE TABLE "AgentNote" (
    "id" TEXT NOT NULL,
    "integrationId" TEXT NOT NULL,
    "day" INTEGER NOT NULL,
    "text" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AgentNote_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "AgentNote_integrationId_day_key" ON "AgentNote"("integrationId", "day");

-- AddForeignKey
ALTER TABLE "AgentNote" ADD CONSTRAINT "AgentNote_integrationId_fkey" FOREIGN KEY ("integrationId") REFERENCES "Integration"("id") ON DELETE CASCADE ON UPDATE CASCADE;
