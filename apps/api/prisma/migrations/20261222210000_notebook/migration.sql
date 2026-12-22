-- The Notebook (F-59): new tables only.

-- CreateEnum
CREATE TYPE "NotebookNoteType" AS ENUM ('quote', 'buyback', 'collect', 'task', 'call', 'note');

-- CreateTable
CREATE TABLE "notebook_contacts" (
    "id" SERIAL NOT NULL,
    "authorId" TEXT NOT NULL,
    "name" TEXT,
    "email" TEXT,
    "phone" TEXT,
    "phoneKey" TEXT,
    "customerId" INTEGER,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "notebook_contacts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "notebook_notes" (
    "id" SERIAL NOT NULL,
    "authorId" TEXT NOT NULL,
    "contactId" INTEGER,
    "type" "NotebookNoteType" NOT NULL DEFAULT 'note',
    "status" TEXT NOT NULL,
    "text" TEXT NOT NULL DEFAULT '',
    "corrections" JSONB,
    "branchId" INTEGER,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "notebook_notes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "notebook_tasks" (
    "id" SERIAL NOT NULL,
    "noteId" INTEGER NOT NULL,
    "position" INTEGER NOT NULL,
    "text" TEXT NOT NULL,
    "dueAt" TIMESTAMPTZ(6),
    "doneAt" TIMESTAMPTZ(6),

    CONSTRAINT "notebook_tasks_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "notebook_quotes" (
    "id" SERIAL NOT NULL,
    "noteId" INTEGER NOT NULL,
    "version" INTEGER NOT NULL,
    "side" TEXT NOT NULL,
    "total" DECIMAL(14,4) NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "sentAt" TIMESTAMPTZ(6),

    CONSTRAINT "notebook_quotes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "notebook_quote_lines" (
    "id" SERIAL NOT NULL,
    "quoteId" INTEGER NOT NULL,
    "position" INTEGER NOT NULL,
    "productId" INTEGER NOT NULL,
    "productName" TEXT NOT NULL,
    "metal" "MetalType" NOT NULL,
    "weight" DECIMAL(10,4) NOT NULL,
    "quantity" INTEGER NOT NULL,
    "percent" DECIMAL(8,4) NOT NULL,
    "spot" DECIMAL(12,4) NOT NULL,
    "unitPrice" DECIMAL(14,4) NOT NULL,
    "lineTotal" DECIMAL(14,4) NOT NULL,

    CONSTRAINT "notebook_quote_lines_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "notebook_contacts_authorId_phoneKey_idx" ON "notebook_contacts"("authorId", "phoneKey");

-- CreateIndex
CREATE INDEX "notebook_contacts_customerId_idx" ON "notebook_contacts"("customerId");

-- CreateIndex
CREATE INDEX "notebook_notes_authorId_createdAt_idx" ON "notebook_notes"("authorId", "createdAt" DESC);

-- CreateIndex
CREATE INDEX "notebook_notes_contactId_idx" ON "notebook_notes"("contactId");

-- CreateIndex
CREATE INDEX "notebook_notes_updatedAt_idx" ON "notebook_notes"("updatedAt");

-- CreateIndex
CREATE INDEX "notebook_tasks_noteId_idx" ON "notebook_tasks"("noteId");

-- CreateIndex
CREATE INDEX "notebook_tasks_doneAt_dueAt_idx" ON "notebook_tasks"("doneAt", "dueAt");

-- CreateIndex
CREATE UNIQUE INDEX "notebook_quotes_noteId_version_key" ON "notebook_quotes"("noteId", "version");

-- CreateIndex
CREATE INDEX "notebook_quote_lines_quoteId_idx" ON "notebook_quote_lines"("quoteId");

-- AddForeignKey
ALTER TABLE "notebook_contacts" ADD CONSTRAINT "notebook_contacts_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notebook_contacts" ADD CONSTRAINT "notebook_contacts_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "customers"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notebook_notes" ADD CONSTRAINT "notebook_notes_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notebook_notes" ADD CONSTRAINT "notebook_notes_contactId_fkey" FOREIGN KEY ("contactId") REFERENCES "notebook_contacts"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notebook_tasks" ADD CONSTRAINT "notebook_tasks_noteId_fkey" FOREIGN KEY ("noteId") REFERENCES "notebook_notes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notebook_quotes" ADD CONSTRAINT "notebook_quotes_noteId_fkey" FOREIGN KEY ("noteId") REFERENCES "notebook_notes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notebook_quote_lines" ADD CONSTRAINT "notebook_quote_lines_quoteId_fkey" FOREIGN KEY ("quoteId") REFERENCES "notebook_quotes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Row level security, as every table (see src/prisma-rls.guard.spec.ts).
ALTER TABLE "notebook_contacts" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "notebook_notes" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "notebook_tasks" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "notebook_quotes" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "notebook_quote_lines" ENABLE ROW LEVEL SECURITY;
