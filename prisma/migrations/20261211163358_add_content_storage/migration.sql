-- CreateTable
CREATE TABLE "content_spaces" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT,
    "key" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'active',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "content_spaces_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "content_documents" (
    "id" TEXT NOT NULL,
    "space_id" TEXT NOT NULL,
    "file" TEXT NOT NULL,
    "data" JSONB NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "status" TEXT NOT NULL DEFAULT 'draft',
    "updated_by_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "content_documents_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "content_releases" (
    "id" TEXT NOT NULL,
    "space_id" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'published',
    "snapshot" JSONB NOT NULL,
    "note" TEXT NOT NULL DEFAULT '',
    "published_by_id" TEXT,
    "published_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "content_releases_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "content_audit_logs" (
    "id" TEXT NOT NULL,
    "space_id" TEXT NOT NULL,
    "actor_id" TEXT,
    "action" TEXT NOT NULL,
    "entity_type" TEXT NOT NULL,
    "entity_id" TEXT,
    "summary" TEXT NOT NULL DEFAULT '',
    "before_data" JSONB,
    "after_data" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "content_audit_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "content_assets" (
    "id" TEXT NOT NULL,
    "space_id" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "storage" TEXT NOT NULL DEFAULT 'cloud',
    "mime_type" TEXT NOT NULL DEFAULT '',
    "size_bytes" INTEGER NOT NULL DEFAULT 0,
    "sha256" TEXT NOT NULL DEFAULT '',
    "status" TEXT NOT NULL DEFAULT 'active',
    "created_by_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "content_assets_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "user_note_likes" (
    "user_id" TEXT NOT NULL,
    "note_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "user_note_likes_pkey" PRIMARY KEY ("user_id","note_id")
);

-- CreateTable
CREATE TABLE "user_route_favorites" (
    "user_id" TEXT NOT NULL,
    "route_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "user_route_favorites_pkey" PRIMARY KEY ("user_id","route_id")
);

-- CreateTable
CREATE TABLE "user_account_follows" (
    "user_id" TEXT NOT NULL,
    "account_name" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "user_account_follows_pkey" PRIMARY KEY ("user_id","account_name")
);

-- CreateTable
CREATE TABLE "user_terms_agreements" (
    "user_id" TEXT NOT NULL,
    "agreed_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "user_terms_agreements_pkey" PRIMARY KEY ("user_id")
);

-- CreateIndex
CREATE UNIQUE INDEX "content_spaces_tenant_id_key" ON "content_spaces"("tenant_id");

-- CreateIndex
CREATE UNIQUE INDEX "content_spaces_key_key" ON "content_spaces"("key");

-- CreateIndex
CREATE INDEX "content_documents_space_id_status_idx" ON "content_documents"("space_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "content_documents_space_id_file_key" ON "content_documents"("space_id", "file");

-- CreateIndex
CREATE INDEX "content_releases_space_id_status_published_at_idx" ON "content_releases"("space_id", "status", "published_at");

-- CreateIndex
CREATE UNIQUE INDEX "content_releases_space_id_version_key" ON "content_releases"("space_id", "version");

-- CreateIndex
CREATE INDEX "content_audit_logs_space_id_created_at_idx" ON "content_audit_logs"("space_id", "created_at");

-- CreateIndex
CREATE INDEX "content_audit_logs_entity_type_entity_id_idx" ON "content_audit_logs"("entity_type", "entity_id");

-- CreateIndex
CREATE INDEX "content_assets_space_id_status_idx" ON "content_assets"("space_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "content_assets_space_id_key_key" ON "content_assets"("space_id", "key");

-- CreateIndex
CREATE INDEX "user_note_likes_note_id_idx" ON "user_note_likes"("note_id");

-- CreateIndex
CREATE INDEX "user_route_favorites_route_id_idx" ON "user_route_favorites"("route_id");

-- CreateIndex
CREATE INDEX "user_account_follows_account_name_idx" ON "user_account_follows"("account_name");

-- AddForeignKey
ALTER TABLE "content_spaces" ADD CONSTRAINT "content_spaces_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "content_documents" ADD CONSTRAINT "content_documents_space_id_fkey" FOREIGN KEY ("space_id") REFERENCES "content_spaces"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "content_documents" ADD CONSTRAINT "content_documents_updated_by_id_fkey" FOREIGN KEY ("updated_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "content_releases" ADD CONSTRAINT "content_releases_space_id_fkey" FOREIGN KEY ("space_id") REFERENCES "content_spaces"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "content_releases" ADD CONSTRAINT "content_releases_published_by_id_fkey" FOREIGN KEY ("published_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "content_audit_logs" ADD CONSTRAINT "content_audit_logs_space_id_fkey" FOREIGN KEY ("space_id") REFERENCES "content_spaces"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "content_audit_logs" ADD CONSTRAINT "content_audit_logs_actor_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "content_assets" ADD CONSTRAINT "content_assets_space_id_fkey" FOREIGN KEY ("space_id") REFERENCES "content_spaces"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "content_assets" ADD CONSTRAINT "content_assets_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_note_likes" ADD CONSTRAINT "user_note_likes_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_route_favorites" ADD CONSTRAINT "user_route_favorites_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_account_follows" ADD CONSTRAINT "user_account_follows_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_terms_agreements" ADD CONSTRAINT "user_terms_agreements_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
