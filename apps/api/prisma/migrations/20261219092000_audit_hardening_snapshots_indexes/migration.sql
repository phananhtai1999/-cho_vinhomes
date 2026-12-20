-- AlterTable
ALTER TABLE "payment_orders" ADD COLUMN     "duration_days_snapshot" INTEGER,
ADD COLUMN     "duration_months_snapshot" INTEGER;

-- CreateIndex
CREATE INDEX "orders_stall_id_status_idx" ON "orders"("stall_id", "status");

-- CreateIndex
CREATE INDEX "orders_buyer_id_status_idx" ON "orders"("buyer_id", "status");

-- CreateIndex
CREATE INDEX "products_deleted_at_availability_created_at_idx" ON "products"("deleted_at", "availability", "created_at");

-- CreateIndex
CREATE INDEX "refresh_tokens_expires_at_revoked_at_idx" ON "refresh_tokens"("expires_at", "revoked_at");
