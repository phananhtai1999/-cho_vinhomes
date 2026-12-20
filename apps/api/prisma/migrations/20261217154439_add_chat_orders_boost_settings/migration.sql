-- CreateEnum
CREATE TYPE "PaymentOrderType" AS ENUM ('STALL_RENTAL', 'MARKETING_BOOST');

-- CreateEnum
CREATE TYPE "ChatMessageType" AS ENUM ('TEXT', 'IMAGE', 'PRODUCT_CARD', 'ORDER_CREATED');

-- CreateEnum
CREATE TYPE "OrderStatus" AS ENUM ('NEW', 'DELIVERING', 'COMPLETED', 'CANCELLED');

-- AlterTable
ALTER TABLE "payment_orders" ADD COLUMN     "marketing_package_id" UUID,
ADD COLUMN     "order_type" "PaymentOrderType" NOT NULL DEFAULT 'STALL_RENTAL',
ALTER COLUMN "package_id" DROP NOT NULL,
ALTER COLUMN "transfer_code" SET DATA TYPE VARCHAR(40);

-- AlterTable
ALTER TABLE "rental_packages" ADD COLUMN     "discount_percent" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "stalls" ADD COLUMN     "featured_until" TIMESTAMPTZ,
ADD COLUMN     "opening_hours" VARCHAR(120);

-- AlterTable
ALTER TABLE "users" ADD COLUMN     "apartment_code" VARCHAR(60),
ADD COLUMN     "building" VARCHAR(60);

-- CreateTable
CREATE TABLE "marketing_packages" (
    "id" UUID NOT NULL,
    "code" VARCHAR(40) NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "duration_days" INTEGER NOT NULL,
    "price_vnd" INTEGER NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "marketing_packages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "stall_boosts" (
    "id" UUID NOT NULL,
    "stall_id" UUID NOT NULL,
    "payment_order_id" UUID NOT NULL,
    "marketing_package_id" UUID NOT NULL,
    "starts_at" TIMESTAMPTZ NOT NULL,
    "expires_at" TIMESTAMPTZ NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "stall_boosts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "conversations" (
    "id" UUID NOT NULL,
    "stall_id" UUID NOT NULL,
    "buyer_id" UUID NOT NULL,
    "last_message_at" TIMESTAMPTZ,
    "last_preview" VARCHAR(200),
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "conversations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "chat_messages" (
    "id" UUID NOT NULL,
    "conversation_id" UUID NOT NULL,
    "sender_id" UUID NOT NULL,
    "type" "ChatMessageType" NOT NULL DEFAULT 'TEXT',
    "content" TEXT,
    "image_key" TEXT,
    "product_json" JSONB,
    "order_id" UUID,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "chat_messages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "orders" (
    "id" UUID NOT NULL,
    "order_code" VARCHAR(32) NOT NULL,
    "stall_id" UUID NOT NULL,
    "buyer_id" UUID NOT NULL,
    "conversation_id" UUID,
    "status" "OrderStatus" NOT NULL DEFAULT 'NEW',
    "total_amount_vnd" INTEGER NOT NULL,
    "delivery_address" VARCHAR(200),
    "note" VARCHAR(255),
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "orders_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "order_items" (
    "id" UUID NOT NULL,
    "order_id" UUID NOT NULL,
    "product_id" UUID,
    "product_name" VARCHAR(160) NOT NULL,
    "unit_price_vnd" INTEGER NOT NULL,
    "quantity" INTEGER NOT NULL,
    "line_total_vnd" INTEGER NOT NULL,

    CONSTRAINT "order_items_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "marketing_packages_code_key" ON "marketing_packages"("code");

-- CreateIndex
CREATE UNIQUE INDEX "stall_boosts_payment_order_id_key" ON "stall_boosts"("payment_order_id");

-- CreateIndex
CREATE INDEX "stall_boosts_stall_id_created_at_idx" ON "stall_boosts"("stall_id", "created_at");

-- CreateIndex
CREATE INDEX "conversations_buyer_id_last_message_at_idx" ON "conversations"("buyer_id", "last_message_at");

-- CreateIndex
CREATE INDEX "conversations_stall_id_last_message_at_idx" ON "conversations"("stall_id", "last_message_at");

-- CreateIndex
CREATE UNIQUE INDEX "conversations_stall_id_buyer_id_key" ON "conversations"("stall_id", "buyer_id");

-- CreateIndex
CREATE INDEX "chat_messages_conversation_id_created_at_idx" ON "chat_messages"("conversation_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "orders_order_code_key" ON "orders"("order_code");

-- CreateIndex
CREATE INDEX "orders_stall_id_created_at_idx" ON "orders"("stall_id", "created_at");

-- CreateIndex
CREATE INDEX "orders_buyer_id_created_at_idx" ON "orders"("buyer_id", "created_at");

-- CreateIndex
CREATE INDEX "order_items_order_id_idx" ON "order_items"("order_id");

-- CreateIndex
CREATE INDEX "payment_orders_order_type_status_idx" ON "payment_orders"("order_type", "status");

-- CreateIndex
CREATE INDEX "stalls_featured_until_status_idx" ON "stalls"("featured_until", "status");

-- AddForeignKey
ALTER TABLE "payment_orders" ADD CONSTRAINT "payment_orders_marketing_package_id_fkey" FOREIGN KEY ("marketing_package_id") REFERENCES "marketing_packages"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stall_boosts" ADD CONSTRAINT "stall_boosts_stall_id_fkey" FOREIGN KEY ("stall_id") REFERENCES "stalls"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stall_boosts" ADD CONSTRAINT "stall_boosts_payment_order_id_fkey" FOREIGN KEY ("payment_order_id") REFERENCES "payment_orders"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stall_boosts" ADD CONSTRAINT "stall_boosts_marketing_package_id_fkey" FOREIGN KEY ("marketing_package_id") REFERENCES "marketing_packages"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "conversations" ADD CONSTRAINT "conversations_stall_id_fkey" FOREIGN KEY ("stall_id") REFERENCES "stalls"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "conversations" ADD CONSTRAINT "conversations_buyer_id_fkey" FOREIGN KEY ("buyer_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "chat_messages" ADD CONSTRAINT "chat_messages_conversation_id_fkey" FOREIGN KEY ("conversation_id") REFERENCES "conversations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "chat_messages" ADD CONSTRAINT "chat_messages_sender_id_fkey" FOREIGN KEY ("sender_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "orders" ADD CONSTRAINT "orders_stall_id_fkey" FOREIGN KEY ("stall_id") REFERENCES "stalls"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "orders" ADD CONSTRAINT "orders_buyer_id_fkey" FOREIGN KEY ("buyer_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "orders" ADD CONSTRAINT "orders_conversation_id_fkey" FOREIGN KEY ("conversation_id") REFERENCES "conversations"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "order_items" ADD CONSTRAINT "order_items_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;
