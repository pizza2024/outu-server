-- AlterTable
ALTER TABLE "content_documents" ADD COLUMN     "deleted_at" TIMESTAMP(3),
ADD COLUMN     "lock_expires_at" TIMESTAMP(3),
ADD COLUMN     "lock_user_id" TEXT,
ADD COLUMN     "publish_at" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "content_trash" (
    "id" TEXT NOT NULL,
    "space_id" TEXT NOT NULL,
    "file" TEXT NOT NULL,
    "itemId" TEXT NOT NULL,
    "data" JSONB NOT NULL,
    "deleted_by_id" TEXT,
    "deleted_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "restored_at" TIMESTAMP(3),

    CONSTRAINT "content_trash_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "content_locks" (
    "id" TEXT NOT NULL,
    "space_id" TEXT NOT NULL,
    "file" TEXT NOT NULL,
    "item_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "content_locks_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "content_trash_space_id_file_restored_at_idx" ON "content_trash"("space_id", "file", "restored_at");

-- CreateIndex
CREATE INDEX "content_locks_expires_at_idx" ON "content_locks"("expires_at");

-- CreateIndex
CREATE UNIQUE INDEX "content_locks_space_id_file_item_id_key" ON "content_locks"("space_id", "file", "item_id");

-- AddForeignKey
ALTER TABLE "content_trash" ADD CONSTRAINT "content_trash_space_id_fkey" FOREIGN KEY ("space_id") REFERENCES "content_spaces"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "content_trash" ADD CONSTRAINT "content_trash_deleted_by_id_fkey" FOREIGN KEY ("deleted_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "content_locks" ADD CONSTRAINT "content_locks_space_id_fkey" FOREIGN KEY ("space_id") REFERENCES "content_spaces"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "content_locks" ADD CONSTRAINT "content_locks_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
