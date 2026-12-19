import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_inventory_vouchers_type" AS ENUM('opening', 'purchase', 'purchase_return', 'customer_return', 'write_off', 'stocktake');
  CREATE TYPE "public"."enum_inventory_vouchers_status" AS ENUM('draft', 'posted', 'cancelled');
  ALTER TYPE "public"."enum_stock_movements_reason" ADD VALUE 'opening';
  ALTER TYPE "public"."enum_stock_movements_reason" ADD VALUE 'purchase';
  ALTER TYPE "public"."enum_stock_movements_reason" ADD VALUE 'purchase_return';
  ALTER TYPE "public"."enum_stock_movements_reason" ADD VALUE 'customer_return';
  ALTER TYPE "public"."enum_stock_movements_reason" ADD VALUE 'write_off';
  ALTER TYPE "public"."enum_stock_movements_reason" ADD VALUE 'stocktake';
  CREATE TABLE "inventory_vouchers_lines" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"product_id" integer NOT NULL,
  	"qty" numeric NOT NULL,
  	"unit_cost" numeric,
  	"vat_rate" numeric,
  	"note" varchar
  );
  
  CREATE TABLE "inventory_vouchers" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"code" varchar,
  	"type" "enum_inventory_vouchers_type" NOT NULL,
  	"status" "enum_inventory_vouchers_status" DEFAULT 'draft' NOT NULL,
  	"doc_date" timestamp(3) with time zone NOT NULL,
  	"supplier_id" integer,
  	"invoice_symbol" varchar,
  	"invoice_no" varchar,
  	"invoice_date" timestamp(3) with time zone,
  	"source_voucher_id" integer,
  	"order_id" integer,
  	"reason" varchar,
  	"amount" numeric,
  	"vat_amount" numeric,
  	"total" numeric,
  	"posted_at" timestamp(3) with time zone,
  	"posted_by_id" integer,
  	"cancelled_at" timestamp(3) with time zone,
  	"cancelled_by_id" integer,
  	"cancel_reason" varchar,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "suppliers" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"name" varchar NOT NULL,
  	"tax_code" varchar,
  	"phone" varchar,
  	"address" varchar,
  	"note" varchar,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "site_settings_vat_rates" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"from" timestamp(3) with time zone NOT NULL,
  	"rate" numeric NOT NULL
  );
  
  ALTER TABLE "products" ADD COLUMN "avg_cost" numeric DEFAULT 0;
  ALTER TABLE "products" ADD COLUMN "stock_value" numeric DEFAULT 0;
  ALTER TABLE "products" ADD COLUMN "vat_rate" numeric;
  ALTER TABLE "orders_lines" ADD COLUMN "vat_rate" numeric;
  ALTER TABLE "stock_movements" ADD COLUMN "voucher_id" integer;
  ALTER TABLE "stock_movements" ADD COLUMN "occurred_at" timestamp(3) with time zone;
  ALTER TABLE "stock_movements" ADD COLUMN "target_qty" numeric;
  ALTER TABLE "stock_movements" ADD COLUMN "unit_cost" numeric;
  ALTER TABLE "stock_movements" ADD COLUMN "value_change" numeric;
  ALTER TABLE "stock_movements" ADD COLUMN "cogs_adjust" numeric;
  ALTER TABLE "stock_movements" ADD COLUMN "qty_after" numeric;
  ALTER TABLE "stock_movements" ADD COLUMN "value_after" numeric;
  ALTER TABLE "stock_movements" ADD COLUMN "avg_after" numeric;
  ALTER TABLE "stock_movements" ADD COLUMN "cost_missing" boolean;
  ALTER TABLE "stock_movements" ADD COLUMN "cancelled" boolean DEFAULT false;
  ALTER TABLE "stock_movements" ADD COLUMN "reverses_id" integer;
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "inventory_vouchers_id" integer;
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "suppliers_id" integer;
  ALTER TABLE "site_settings" ADD COLUMN "locked_through" timestamp(3) with time zone;
  ALTER TABLE "inventory_vouchers_lines" ADD CONSTRAINT "inventory_vouchers_lines_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "inventory_vouchers_lines" ADD CONSTRAINT "inventory_vouchers_lines_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."inventory_vouchers"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "inventory_vouchers" ADD CONSTRAINT "inventory_vouchers_supplier_id_suppliers_id_fk" FOREIGN KEY ("supplier_id") REFERENCES "public"."suppliers"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "inventory_vouchers" ADD CONSTRAINT "inventory_vouchers_source_voucher_id_inventory_vouchers_id_fk" FOREIGN KEY ("source_voucher_id") REFERENCES "public"."inventory_vouchers"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "inventory_vouchers" ADD CONSTRAINT "inventory_vouchers_order_id_orders_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."orders"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "inventory_vouchers" ADD CONSTRAINT "inventory_vouchers_posted_by_id_users_id_fk" FOREIGN KEY ("posted_by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "inventory_vouchers" ADD CONSTRAINT "inventory_vouchers_cancelled_by_id_users_id_fk" FOREIGN KEY ("cancelled_by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "site_settings_vat_rates" ADD CONSTRAINT "site_settings_vat_rates_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."site_settings"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "inventory_vouchers_lines_order_idx" ON "inventory_vouchers_lines" USING btree ("_order");
  CREATE INDEX "inventory_vouchers_lines_parent_id_idx" ON "inventory_vouchers_lines" USING btree ("_parent_id");
  CREATE INDEX "inventory_vouchers_lines_product_idx" ON "inventory_vouchers_lines" USING btree ("product_id");
  CREATE UNIQUE INDEX "inventory_vouchers_code_idx" ON "inventory_vouchers" USING btree ("code");
  CREATE INDEX "inventory_vouchers_status_idx" ON "inventory_vouchers" USING btree ("status");
  CREATE INDEX "inventory_vouchers_doc_date_idx" ON "inventory_vouchers" USING btree ("doc_date");
  CREATE INDEX "inventory_vouchers_supplier_idx" ON "inventory_vouchers" USING btree ("supplier_id");
  CREATE INDEX "inventory_vouchers_source_voucher_idx" ON "inventory_vouchers" USING btree ("source_voucher_id");
  CREATE INDEX "inventory_vouchers_order_idx" ON "inventory_vouchers" USING btree ("order_id");
  CREATE INDEX "inventory_vouchers_posted_by_idx" ON "inventory_vouchers" USING btree ("posted_by_id");
  CREATE INDEX "inventory_vouchers_cancelled_by_idx" ON "inventory_vouchers" USING btree ("cancelled_by_id");
  CREATE INDEX "inventory_vouchers_updated_at_idx" ON "inventory_vouchers" USING btree ("updated_at");
  CREATE INDEX "inventory_vouchers_created_at_idx" ON "inventory_vouchers" USING btree ("created_at");
  CREATE INDEX "suppliers_updated_at_idx" ON "suppliers" USING btree ("updated_at");
  CREATE INDEX "suppliers_created_at_idx" ON "suppliers" USING btree ("created_at");
  CREATE INDEX "site_settings_vat_rates_order_idx" ON "site_settings_vat_rates" USING btree ("_order");
  CREATE INDEX "site_settings_vat_rates_parent_id_idx" ON "site_settings_vat_rates" USING btree ("_parent_id");
  ALTER TABLE "stock_movements" ADD CONSTRAINT "stock_movements_voucher_id_inventory_vouchers_id_fk" FOREIGN KEY ("voucher_id") REFERENCES "public"."inventory_vouchers"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "stock_movements" ADD CONSTRAINT "stock_movements_reverses_id_stock_movements_id_fk" FOREIGN KEY ("reverses_id") REFERENCES "public"."stock_movements"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_inventory_vouchers_fk" FOREIGN KEY ("inventory_vouchers_id") REFERENCES "public"."inventory_vouchers"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_suppliers_fk" FOREIGN KEY ("suppliers_id") REFERENCES "public"."suppliers"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "stock_movements_voucher_idx" ON "stock_movements" USING btree ("voucher_id");
  CREATE INDEX "stock_movements_occurred_at_idx" ON "stock_movements" USING btree ("occurred_at");
  CREATE INDEX "stock_movements_cancelled_idx" ON "stock_movements" USING btree ("cancelled");
  CREATE INDEX "stock_movements_reverses_idx" ON "stock_movements" USING btree ("reverses_id");
  CREATE INDEX "payload_locked_documents_rels_inventory_vouchers_id_idx" ON "payload_locked_documents_rels" USING btree ("inventory_vouchers_id");
  CREATE INDEX "payload_locked_documents_rels_suppliers_id_idx" ON "payload_locked_documents_rels" USING btree ("suppliers_id");`)

  // Backfill (spec "Đổi trên dữ liệu đang có"), in order. occurred_at is added nullable above and made NOT NULL once filled.
  // 1. Old ledger rows happened when they were written.
  await db.execute(sql`
  UPDATE "stock_movements" SET "occurred_at" = "created_at" WHERE "occurred_at" IS NULL;
  ALTER TABLE "stock_movements" ALTER COLUMN "occurred_at" SET NOT NULL;`)

  // 2. Every product's ledger must add up to its stock: one reconciling row where it does not
  //    (including products with stock but no ledger row at all). The row stands for stock that existed before anything
  //    was tracked, so it opens the chain: 1 ms before the product's earliest row, or at the product's creation when it
  //    has none. Dated at migration time instead, it would land after a tồn-đầu-kỳ voucher dated earlier (a "set"
  //    voucher) and add the same units on top of it.
  await db.execute(sql`
  INSERT INTO "stock_movements" ("product_id", "qty_change", "reason", "note", "occurred_at")
  SELECT p."id", p."stock_qty" - COALESCE(m."total", 0), 'manual_adjust'::"enum_stock_movements_reason", 'Đối chiếu khi chuyển đổi',
         COALESCE(m."first" - interval '1 millisecond', p."created_at")
  FROM "products" p
  LEFT JOIN (SELECT "product_id", SUM("qty_change") AS "total", MIN("occurred_at") AS "first" FROM "stock_movements" GROUP BY "product_id") m ON m."product_id" = p."id"
  WHERE p."stock_qty" <> COALESCE(m."total", 0);`)

  // 3. Running quantity per product in (occurred_at, id) order; no cost is known for old rows.
  await db.execute(sql`
  UPDATE "stock_movements" s
  SET "qty_after" = c."qty_after", "unit_cost" = 0, "value_change" = 0, "cogs_adjust" = 0,
      "value_after" = 0, "avg_after" = 0, "cost_missing" = true
  FROM (
    SELECT "id", SUM("qty_change") OVER (PARTITION BY "product_id" ORDER BY "occurred_at", "id" ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW) AS "qty_after"
    FROM "stock_movements"
  ) c
  WHERE s."id" = c."id";`)

  // 4. Products start at zero value (product vat_rate stays empty = follow the table). Order lines get the rate
  //    in force when the order was made: 8 % from 01/07/2025 through 31/12/2026 Vietnam time (NĐ 174/2025), else 10 %.
  await db.execute(sql`
  UPDATE "products" SET "stock_value" = 0, "avg_cost" = 0;
  UPDATE "orders_lines" l
  SET "vat_rate" = CASE WHEN o."created_at" >= '2025-07-01 00:00:00+07' AND o."created_at" < '2027-01-01 00:00:00+07' THEN 8 ELSE 10 END
  FROM "orders" o
  WHERE o."id" = l."_parent_id" AND l."vat_rate" IS NULL;
  UPDATE "stock_movements" SET "cancelled" = false;`)

  // 5. Default VAT table (NĐ 174/2025; the 2027 row is inferred, the owner edits it if the cut is extended).
  //    Dates are 12:00 UTC of the day, as the admin day picker stores them. A fresh database has no settings row yet.
  await db.execute(sql`
  INSERT INTO "site_settings" ("updated_at", "created_at") SELECT now(), now() WHERE NOT EXISTS (SELECT 1 FROM "site_settings");
  INSERT INTO "site_settings_vat_rates" ("_order", "_parent_id", "id", "from", "rate")
  SELECT v."ord", s."id", substr(md5(random()::text || clock_timestamp()::text || v."ord"::text), 1, 24), v."from_at", v."rate"
  FROM (SELECT "id" FROM "site_settings" ORDER BY "id" LIMIT 1) s
  CROSS JOIN (VALUES (1, timestamptz '2025-07-01 12:00:00+00', 8), (2, timestamptz '2027-01-01 12:00:00+00', 10)) AS v("ord", "from_at", "rate")
  WHERE NOT EXISTS (SELECT 1 FROM "site_settings_vat_rates");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  // Foreign keys into the dropped tables go first: DROP TABLE … CASCADE would remove them and the named drops would fail.
  // Rows with the new reasons (opening, purchase, …) make the enum cast below fail, which rolls the down back.
  await db.execute(sql`
   ALTER TABLE "stock_movements" DROP CONSTRAINT "stock_movements_voucher_id_inventory_vouchers_id_fk";
  ALTER TABLE "stock_movements" DROP CONSTRAINT "stock_movements_reverses_id_stock_movements_id_fk";
  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_inventory_vouchers_fk";
  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_suppliers_fk";
  ALTER TABLE "inventory_vouchers_lines" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "inventory_vouchers" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "suppliers" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "site_settings_vat_rates" DISABLE ROW LEVEL SECURITY;
  DROP TABLE "inventory_vouchers_lines" CASCADE;
  DROP TABLE "inventory_vouchers" CASCADE;
  DROP TABLE "suppliers" CASCADE;
  DROP TABLE "site_settings_vat_rates" CASCADE;
  ALTER TABLE "stock_movements" ALTER COLUMN "reason" SET DATA TYPE text;
  DROP TYPE "public"."enum_stock_movements_reason";
  CREATE TYPE "public"."enum_stock_movements_reason" AS ENUM('sale', 'cancel_restore', 'manual_adjust');
  ALTER TABLE "stock_movements" ALTER COLUMN "reason" SET DATA TYPE "public"."enum_stock_movements_reason" USING "reason"::"public"."enum_stock_movements_reason";
  DROP INDEX "stock_movements_voucher_idx";
  DROP INDEX "stock_movements_occurred_at_idx";
  DROP INDEX "stock_movements_cancelled_idx";
  DROP INDEX "stock_movements_reverses_idx";
  DROP INDEX "payload_locked_documents_rels_inventory_vouchers_id_idx";
  DROP INDEX "payload_locked_documents_rels_suppliers_id_idx";
  ALTER TABLE "products" DROP COLUMN "avg_cost";
  ALTER TABLE "products" DROP COLUMN "stock_value";
  ALTER TABLE "products" DROP COLUMN "vat_rate";
  ALTER TABLE "orders_lines" DROP COLUMN "vat_rate";
  ALTER TABLE "stock_movements" DROP COLUMN "voucher_id";
  ALTER TABLE "stock_movements" DROP COLUMN "occurred_at";
  ALTER TABLE "stock_movements" DROP COLUMN "target_qty";
  ALTER TABLE "stock_movements" DROP COLUMN "unit_cost";
  ALTER TABLE "stock_movements" DROP COLUMN "value_change";
  ALTER TABLE "stock_movements" DROP COLUMN "cogs_adjust";
  ALTER TABLE "stock_movements" DROP COLUMN "qty_after";
  ALTER TABLE "stock_movements" DROP COLUMN "value_after";
  ALTER TABLE "stock_movements" DROP COLUMN "avg_after";
  ALTER TABLE "stock_movements" DROP COLUMN "cost_missing";
  ALTER TABLE "stock_movements" DROP COLUMN "cancelled";
  ALTER TABLE "stock_movements" DROP COLUMN "reverses_id";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "inventory_vouchers_id";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "suppliers_id";
  ALTER TABLE "site_settings" DROP COLUMN "locked_through";
  DROP TYPE "public"."enum_inventory_vouchers_type";
  DROP TYPE "public"."enum_inventory_vouchers_status";`)
}
