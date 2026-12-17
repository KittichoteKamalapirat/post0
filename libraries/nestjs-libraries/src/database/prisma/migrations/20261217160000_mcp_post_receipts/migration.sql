-- CreateTable
CREATE TABLE "McpPostReceipt" (
    "keyHash" TEXT NOT NULL,
    "requestHash" TEXT NOT NULL,
    "postId" TEXT NOT NULL,
    "result" JSONB NOT NULL,

    CONSTRAINT "McpPostReceipt_pkey" PRIMARY KEY ("keyHash")
);

-- CreateIndex
CREATE UNIQUE INDEX "McpPostReceipt_postId_key" ON "McpPostReceipt"("postId");

-- AddForeignKey
ALTER TABLE "McpPostReceipt" ADD CONSTRAINT "McpPostReceipt_postId_fkey" FOREIGN KEY ("postId") REFERENCES "Post"("id") ON DELETE CASCADE ON UPDATE CASCADE;
