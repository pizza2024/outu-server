-- AddForeignKey
ALTER TABLE "orders" ADD CONSTRAINT "orders_guide_id_fkey" FOREIGN KEY ("guide_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
