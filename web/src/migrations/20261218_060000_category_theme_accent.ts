import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

// Light-only redesign: the gaming categories keep their marker but render a light accent band, not a dark page.
export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`ALTER TYPE "public"."enum_categories_theme" RENAME VALUE 'dark' TO 'accent';`)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`ALTER TYPE "public"."enum_categories_theme" RENAME VALUE 'accent' TO 'dark';`)
}
