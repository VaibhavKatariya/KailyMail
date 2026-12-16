ALTER TABLE "app_settings" ADD COLUMN "send_as_enabled" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "domains" ADD COLUMN "send_as" boolean DEFAULT false NOT NULL;--> statement-breakpoint
CREATE TABLE "send_as_addresses" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL REFERENCES "users"("id") ON DELETE cascade,
	"address" text NOT NULL,
	"name" text,
	"reply_to" text,
	"method" text DEFAULT 'none' NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"code_hash" text,
	"code_expires_at" bigint,
	"code_attempts" bigint DEFAULT 0 NOT NULL,
	"smtp_host" text,
	"smtp_port" bigint,
	"smtp_security" text,
	"smtp_username" text,
	"smtp_password" text,
	"domain_id" text REFERENCES "domains"("id") ON DELETE set null,
	"verified_at" bigint,
	"created_at" bigint NOT NULL
);--> statement-breakpoint
CREATE UNIQUE INDEX "send_as_addresses_user_address_idx" ON "send_as_addresses" ("user_id","address");--> statement-breakpoint
CREATE INDEX "send_as_addresses_domain_idx" ON "send_as_addresses" ("domain_id");
