-- CreateTable
CREATE TABLE "crm_support_ticket" (
    "id" UUID NOT NULL,
    "customerId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "orderId" TEXT,
    "attemptId" TEXT,
    "body" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "crm_support_ticket_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "crm_support_reply" (
    "id" UUID NOT NULL,
    "ticketId" UUID NOT NULL,
    "authorId" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "crm_support_reply_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "crm_customer_note" (
    "id" UUID NOT NULL,
    "customerId" TEXT NOT NULL,
    "authorId" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "crm_customer_note_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "crm_received_event" (
    "source" TEXT NOT NULL,
    "eventId" TEXT NOT NULL,
    "event" JSONB NOT NULL,
    "receivedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "crm_received_event_pkey" PRIMARY KEY ("source","eventId")
);

-- CreateIndex
CREATE INDEX "crm_support_ticket_customerId_createdAt_id_idx" ON "crm_support_ticket"("customerId", "createdAt", "id");

-- CreateIndex
CREATE INDEX "crm_support_reply_ticketId_createdAt_id_idx" ON "crm_support_reply"("ticketId", "createdAt", "id");

-- CreateIndex
CREATE INDEX "crm_customer_note_customerId_createdAt_id_idx" ON "crm_customer_note"("customerId", "createdAt", "id");

-- AddForeignKey
ALTER TABLE "crm_support_ticket" ADD CONSTRAINT "crm_support_ticket_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "customer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "crm_support_reply" ADD CONSTRAINT "crm_support_reply_ticketId_fkey" FOREIGN KEY ("ticketId") REFERENCES "crm_support_ticket"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "crm_support_reply" ADD CONSTRAINT "crm_support_reply_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "crm_customer_note" ADD CONSTRAINT "crm_customer_note_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "customer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "crm_customer_note" ADD CONSTRAINT "crm_customer_note_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Preserve the ticket discriminator even for non-application writers.
ALTER TABLE "crm_support_ticket" ADD CONSTRAINT "crm_support_ticket_context_check" CHECK (
  ("kind" = 'order_question' AND "orderId" IS NOT NULL AND "attemptId" IS NULL)
  OR ("kind" = 'failed_purchase' AND "attemptId" IS NOT NULL AND "orderId" IS NULL)
);
