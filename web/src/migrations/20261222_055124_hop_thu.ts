import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_conversations_channel" AS ENUM('messenger', 'comment', 'web');
  CREATE TYPE "public"."enum_conversations_status" AS ENUM('bot', 'waiting', 'done');
  CREATE TYPE "public"."enum_inbox_messages_sender" AS ENUM('customer', 'bot', 'staff_inbox', 'staff_app');
  ALTER TYPE "public"."enum_request_logs_kind" ADD VALUE 'chat';
  CREATE TABLE "conversations" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"key" varchar NOT NULL,
  	"channel" "enum_conversations_channel" NOT NULL,
  	"external_id" varchar NOT NULL,
  	"customer_id" varchar,
  	"customer_name" varchar,
  	"status" "enum_conversations_status" DEFAULT 'bot',
  	"handoff_reason" varchar,
  	"bot_paused_until" timestamp(3) with time zone,
  	"bot_lock_until" timestamp(3) with time zone,
  	"last_inbound_at" timestamp(3) with time zone,
  	"last_message_at" timestamp(3) with time zone,
  	"post_platform_post_id" varchar,
  	"post_content" varchar,
  	"post_permalink" varchar,
  	"private_reply_sent" boolean,
  	"ip_hash" varchar,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "inbox_messages" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"conversation_id" integer NOT NULL,
  	"sender" "enum_inbox_messages_sender" NOT NULL,
  	"text" varchar,
  	"has_attachment" boolean,
  	"external_id" varchar,
  	"author_id" varchar,
  	"reply_to_external_id" varchar,
  	"staff_user_id" integer,
  	"error" varchar,
  	"sent_at" timestamp(3) with time zone NOT NULL,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "conversations_id" integer;
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "inbox_messages_id" integer;
  ALTER TABLE "site_settings" ADD COLUMN "bot_enabled" boolean DEFAULT true;
  ALTER TABLE "inbox_messages" ADD CONSTRAINT "inbox_messages_conversation_id_conversations_id_fk" FOREIGN KEY ("conversation_id") REFERENCES "public"."conversations"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "inbox_messages" ADD CONSTRAINT "inbox_messages_staff_user_id_users_id_fk" FOREIGN KEY ("staff_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  CREATE UNIQUE INDEX "conversations_key_idx" ON "conversations" USING btree ("key");
  CREATE INDEX "conversations_channel_idx" ON "conversations" USING btree ("channel");
  CREATE INDEX "conversations_status_idx" ON "conversations" USING btree ("status");
  CREATE INDEX "conversations_last_inbound_at_idx" ON "conversations" USING btree ("last_inbound_at");
  CREATE INDEX "conversations_last_message_at_idx" ON "conversations" USING btree ("last_message_at");
  CREATE INDEX "conversations_updated_at_idx" ON "conversations" USING btree ("updated_at");
  CREATE INDEX "conversations_created_at_idx" ON "conversations" USING btree ("created_at");
  CREATE INDEX "inbox_messages_conversation_idx" ON "inbox_messages" USING btree ("conversation_id");
  CREATE UNIQUE INDEX "inbox_messages_external_id_idx" ON "inbox_messages" USING btree ("external_id");
  CREATE INDEX "inbox_messages_staff_user_idx" ON "inbox_messages" USING btree ("staff_user_id");
  CREATE INDEX "inbox_messages_sent_at_idx" ON "inbox_messages" USING btree ("sent_at");
  CREATE INDEX "inbox_messages_updated_at_idx" ON "inbox_messages" USING btree ("updated_at");
  CREATE INDEX "inbox_messages_created_at_idx" ON "inbox_messages" USING btree ("created_at");
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_conversations_fk" FOREIGN KEY ("conversations_id") REFERENCES "public"."conversations"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_inbox_messages_fk" FOREIGN KEY ("inbox_messages_id") REFERENCES "public"."inbox_messages"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "payload_locked_documents_rels_conversations_id_idx" ON "payload_locked_documents_rels" USING btree ("conversations_id");
  CREATE INDEX "payload_locked_documents_rels_inbox_messages_id_idx" ON "payload_locked_documents_rels" USING btree ("inbox_messages_id");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "conversations" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "inbox_messages" DISABLE ROW LEVEL SECURITY;
  DROP TABLE "conversations" CASCADE;
  DROP TABLE "inbox_messages" CASCADE;
  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_conversations_fk";
  
  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_inbox_messages_fk";
  
  ALTER TABLE "request_logs" ALTER COLUMN "kind" SET DATA TYPE text;
  DROP TYPE "public"."enum_request_logs_kind";
  CREATE TYPE "public"."enum_request_logs_kind" AS ENUM('lookup', 'checkout', 'inquiry');
  ALTER TABLE "request_logs" ALTER COLUMN "kind" SET DATA TYPE "public"."enum_request_logs_kind" USING "kind"::"public"."enum_request_logs_kind";
  DROP INDEX "payload_locked_documents_rels_conversations_id_idx";
  DROP INDEX "payload_locked_documents_rels_inbox_messages_id_idx";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "conversations_id";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "inbox_messages_id";
  ALTER TABLE "site_settings" DROP COLUMN "bot_enabled";
  DROP TYPE "public"."enum_conversations_channel";
  DROP TYPE "public"."enum_conversations_status";
  DROP TYPE "public"."enum_inbox_messages_sender";`)
}
