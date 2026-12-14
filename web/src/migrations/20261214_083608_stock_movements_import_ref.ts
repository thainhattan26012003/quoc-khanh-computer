import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "stock_movements" ADD COLUMN "import_ref" varchar;
  CREATE INDEX "stock_movements_import_ref_idx" ON "stock_movements" USING btree ("import_ref");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   DROP INDEX "stock_movements_import_ref_idx";
  ALTER TABLE "stock_movements" DROP COLUMN "import_ref";`)
}
