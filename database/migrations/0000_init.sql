CREATE TABLE "audit_logs" (
	"id" varchar(36) PRIMARY KEY NOT NULL,
	"user_id" varchar(36),
	"action" varchar(100) NOT NULL,
	"entity_name" varchar(50) NOT NULL,
	"entity_id" varchar(36) NOT NULL,
	"old_values" jsonb,
	"new_values" jsonb,
	"ip_address" varchar(45),
	"tenant_id" varchar(36),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "document_sequences" (
	"id" varchar(36) PRIMARY KEY NOT NULL,
	"tenant_id" varchar(36) NOT NULL,
	"prefix" varchar(10) NOT NULL,
	"period" varchar(7) NOT NULL,
	"last_value" integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE "error_logs" (
	"id" varchar(36) PRIMARY KEY NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"digest" varchar(100),
	"fingerprint" varchar(40) NOT NULL,
	"source" varchar(20) NOT NULL,
	"error_name" varchar(100),
	"message" varchar(1000) NOT NULL,
	"stack" text,
	"action_name" varchar(150),
	"path" varchar(500),
	"method" varchar(10),
	"app_version" varchar(40),
	"user_id" varchar(36),
	"role" varchar(20),
	"user_agent" varchar(200),
	"context" jsonb,
	"status" varchar(10) DEFAULT 'NEW' NOT NULL,
	"resolved_at" timestamp with time zone,
	"resolver_user_id" varchar(36),
	"note" varchar(500),
	CONSTRAINT "ck_error_logs_status" CHECK ("error_logs"."status" IN ('NEW', 'RESOLVED', 'IGNORED')),
	CONSTRAINT "ck_error_logs_source" CHECK ("error_logs"."source" IN ('SERVER_ACTION', 'PAGE', 'ROUTE', 'CRON', 'CLIENT', 'EXTERNAL'))
);
--> statement-breakpoint
CREATE TABLE "example_sale_items" (
	"id" varchar(36) PRIMARY KEY NOT NULL,
	"tenant_id" varchar(36) NOT NULL,
	"example_sale_id" varchar(36) NOT NULL,
	"position" integer NOT NULL,
	"example_id" varchar(36) NOT NULL,
	"item_name" varchar(100) NOT NULL,
	"quantity" integer NOT NULL,
	"unit_price" bigint NOT NULL,
	CONSTRAINT "ck_example_sale_items_quantity" CHECK ("example_sale_items"."quantity" > 0),
	CONSTRAINT "ck_example_sale_items_unit_price" CHECK ("example_sale_items"."unit_price" >= 0)
);
--> statement-breakpoint
CREATE TABLE "example_sales" (
	"id" varchar(36) PRIMARY KEY NOT NULL,
	"tenant_id" varchar(36) NOT NULL,
	"number" varchar(30),
	"sale_date" date NOT NULL,
	"customer_name" varchar(100) NOT NULL,
	"status" varchar(30) DEFAULT 'DRAFT' NOT NULL,
	"total" bigint NOT NULL,
	"notes" varchar(500),
	"finalized_at" timestamp with time zone,
	"finalized_by" varchar(36),
	"cancelled_at" timestamp with time zone,
	"cancelled_by" varchar(36),
	"cancel_reason" varchar(500),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" varchar(36),
	"updated_by" varchar(36),
	CONSTRAINT "ck_example_sales_status" CHECK ("example_sales"."status" IN ('DRAFT', 'FINAL', 'CANCELLED')),
	CONSTRAINT "ck_example_sales_number" CHECK (("example_sales"."status" = 'DRAFT') = ("example_sales"."number" IS NULL))
);
--> statement-breakpoint
CREATE TABLE "examples" (
	"id" varchar(36) PRIMARY KEY NOT NULL,
	"tenant_id" varchar(36) NOT NULL,
	"number" varchar(30) NOT NULL,
	"name" varchar(100) NOT NULL,
	"category" varchar(30) NOT NULL,
	"status" varchar(30) NOT NULL,
	"amount" bigint NOT NULL,
	"quantity" integer,
	"due_date" date,
	"contact_phone" varchar(20),
	"is_priority" boolean DEFAULT false NOT NULL,
	"notes" varchar(500),
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" varchar(36),
	"updated_by" varchar(36),
	CONSTRAINT "ck_examples_category" CHECK ("examples"."category" IN ('GOODS', 'SERVICE')),
	CONSTRAINT "ck_examples_status" CHECK ("examples"."status" IN ('DRAFT', 'ACTIVE', 'DONE'))
);
--> statement-breakpoint
CREATE TABLE "login_attempts" (
	"id" varchar(36) PRIMARY KEY NOT NULL,
	"email" varchar(100) NOT NULL,
	"ip_address" varchar(45),
	"success" boolean NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "notifications" (
	"id" varchar(36) PRIMARY KEY NOT NULL,
	"user_id" varchar(36) NOT NULL,
	"kind" varchar(30) NOT NULL,
	"title" varchar(120) NOT NULL,
	"body" varchar(300),
	"href" varchar(200) NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"read_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "payment_bank_accounts" (
	"id" varchar(36) PRIMARY KEY NOT NULL,
	"bank_name" varchar(50) NOT NULL,
	"account_number" varchar(50) NOT NULL,
	"account_name" varchar(100) NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "platform_settings" (
	"id" varchar(36) PRIMARY KEY NOT NULL,
	"admin_phone" varchar(20),
	"qris_image_key" varchar(255),
	"free_days" integer DEFAULT 30 NOT NULL,
	"discount_6" integer DEFAULT 10 NOT NULL,
	"discount_12" integer DEFAULT 20 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sessions" (
	"id" varchar(36) PRIMARY KEY NOT NULL,
	"user_id" varchar(36) NOT NULL,
	"device_id" varchar(36) NOT NULL,
	"device_label" varchar(120) NOT NULL,
	"ip_address" varchar(45),
	"location" varchar(100),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"revoked_at" timestamp with time zone,
	"revoked_reason" varchar(20)
);
--> statement-breakpoint
CREATE TABLE "subscription_payments" (
	"id" varchar(36) PRIMARY KEY NOT NULL,
	"subscription_id" varchar(36) NOT NULL,
	"tenant_id" varchar(36) NOT NULL,
	"status" varchar(20) NOT NULL,
	"proof_key" varchar(255),
	"note" varchar(255),
	"amount_received" bigint,
	"review_note" varchar(255),
	"reviewed_at" timestamp with time zone,
	"reviewed_by" varchar(36),
	"created_by" varchar(36) NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ck_subscription_payments_status" CHECK ("subscription_payments"."status" IN ('PENDING', 'ACCEPTED', 'REJECTED'))
);
--> statement-breakpoint
CREATE TABLE "subscription_plans" (
	"id" varchar(36) PRIMARY KEY NOT NULL,
	"months" smallint NOT NULL,
	"price" bigint DEFAULT 0 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "subscriptions" (
	"id" varchar(36) PRIMARY KEY NOT NULL,
	"tenant_id" varchar(36) NOT NULL,
	"months" smallint NOT NULL,
	"price" bigint NOT NULL,
	"status" varchar(20) NOT NULL,
	"starts_at" timestamp with time zone,
	"ends_at" timestamp with time zone,
	"paid_at" timestamp with time zone,
	"amount_paid" bigint DEFAULT 0 NOT NULL,
	"note" varchar(255),
	"rejected_at" timestamp with time zone,
	"rejection_note" varchar(255),
	"created_by" varchar(36) NOT NULL,
	"confirmed_by" varchar(36),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ck_subscriptions_status" CHECK ("subscriptions"."status" IN ('CLAIMED', 'UNDERPAID', 'ACTIVE', 'REJECTED'))
);
--> statement-breakpoint
CREATE TABLE "tenant_plan_prices" (
	"id" varchar(36) PRIMARY KEY NOT NULL,
	"tenant_id" varchar(36) NOT NULL,
	"months" smallint NOT NULL,
	"price" bigint NOT NULL,
	"note" varchar(255),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "tenants" (
	"id" varchar(36) PRIMARY KEY NOT NULL,
	"name" varchar(100) NOT NULL,
	"business_type" varchar(100),
	"address" varchar(255),
	"phone_number" varchar(20),
	"is_active" boolean DEFAULT true NOT NULL,
	"subscription_until" timestamp with time zone DEFAULT now() + interval '30 days' NOT NULL,
	"last_reminder_key" varchar(30),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" varchar(36),
	"updated_by" varchar(36)
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" varchar(36) PRIMARY KEY NOT NULL,
	"full_name" varchar(100) NOT NULL,
	"email" varchar(100) NOT NULL,
	"phone_number" varchar(20),
	"password_hash" varchar(255) NOT NULL,
	"role" varchar(20) DEFAULT 'USER' NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"must_change_password" boolean DEFAULT false NOT NULL,
	"session_version" integer DEFAULT 0 NOT NULL,
	"tenant_id" varchar(36),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" varchar(36),
	"updated_by" varchar(36),
	CONSTRAINT "ck_users_role" CHECK ("role" IN ('SUPERADMIN', 'ADMIN', 'USER')),
	CONSTRAINT "ck_users_platform_tenant" CHECK (NOT ("users"."role" = 'SUPERADMIN' AND "users"."tenant_id" IS NOT NULL))
);
--> statement-breakpoint
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "document_sequences" ADD CONSTRAINT "document_sequences_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "example_sale_items" ADD CONSTRAINT "example_sale_items_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "example_sale_items" ADD CONSTRAINT "example_sale_items_example_sale_id_example_sales_id_fk" FOREIGN KEY ("example_sale_id") REFERENCES "public"."example_sales"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "example_sale_items" ADD CONSTRAINT "example_sale_items_example_id_examples_id_fk" FOREIGN KEY ("example_id") REFERENCES "public"."examples"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "example_sales" ADD CONSTRAINT "example_sales_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "example_sales" ADD CONSTRAINT "example_sales_finalized_by_users_id_fk" FOREIGN KEY ("finalized_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "example_sales" ADD CONSTRAINT "example_sales_cancelled_by_users_id_fk" FOREIGN KEY ("cancelled_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "example_sales" ADD CONSTRAINT "example_sales_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "example_sales" ADD CONSTRAINT "example_sales_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "examples" ADD CONSTRAINT "examples_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "examples" ADD CONSTRAINT "examples_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "examples" ADD CONSTRAINT "examples_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "subscription_payments" ADD CONSTRAINT "subscription_payments_subscription_id_subscriptions_id_fk" FOREIGN KEY ("subscription_id") REFERENCES "public"."subscriptions"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "subscription_payments" ADD CONSTRAINT "subscription_payments_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "subscription_payments" ADD CONSTRAINT "subscription_payments_reviewed_by_users_id_fk" FOREIGN KEY ("reviewed_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "subscription_payments" ADD CONSTRAINT "subscription_payments_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "subscriptions" ADD CONSTRAINT "subscriptions_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "subscriptions" ADD CONSTRAINT "subscriptions_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "subscriptions" ADD CONSTRAINT "subscriptions_confirmed_by_users_id_fk" FOREIGN KEY ("confirmed_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tenant_plan_prices" ADD CONSTRAINT "tenant_plan_prices_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tenants" ADD CONSTRAINT "tenants_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tenants" ADD CONSTRAINT "tenants_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "users_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "users_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "users_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_audit_logs_tenant_id_created_at" ON "audit_logs" USING btree ("tenant_id","created_at");--> statement-breakpoint
CREATE INDEX "idx_audit_logs_entity_name_entity_id" ON "audit_logs" USING btree ("entity_name","entity_id");--> statement-breakpoint
CREATE INDEX "idx_audit_logs_user_id" ON "audit_logs" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "idx_audit_logs_created_at" ON "audit_logs" USING btree ("created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_document_sequences_tenant_id_prefix_period" ON "document_sequences" USING btree ("tenant_id","prefix","period");--> statement-breakpoint
CREATE INDEX "idx_error_logs_created_at" ON "error_logs" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "idx_error_logs_fingerprint_created_at" ON "error_logs" USING btree ("fingerprint","created_at");--> statement-breakpoint
CREATE INDEX "idx_error_logs_digest" ON "error_logs" USING btree ("digest");--> statement-breakpoint
CREATE INDEX "idx_example_sale_items_tenant_id" ON "example_sale_items" USING btree ("tenant_id");--> statement-breakpoint
CREATE INDEX "idx_example_sale_items_example_sale_id" ON "example_sale_items" USING btree ("example_sale_id");--> statement-breakpoint
CREATE INDEX "idx_example_sale_items_example_id" ON "example_sale_items" USING btree ("example_id");--> statement-breakpoint
CREATE INDEX "idx_example_sales_tenant_id_sale_date" ON "example_sales" USING btree ("tenant_id","sale_date");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_example_sales_tenant_id_number" ON "example_sales" USING btree ("tenant_id","number");--> statement-breakpoint
CREATE INDEX "idx_examples_tenant_id" ON "examples" USING btree ("tenant_id");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_examples_tenant_id_number" ON "examples" USING btree ("tenant_id","number");--> statement-breakpoint
CREATE INDEX "idx_login_attempts_email_created_at" ON "login_attempts" USING btree ("email","created_at");--> statement-breakpoint
CREATE INDEX "idx_login_attempts_ip_address_created_at" ON "login_attempts" USING btree ("ip_address","created_at");--> statement-breakpoint
CREATE INDEX "idx_notifications_user_id_read_at_created_at" ON "notifications" USING btree ("user_id","read_at","created_at");--> statement-breakpoint
CREATE INDEX "idx_sessions_user_id_created_at" ON "sessions" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE INDEX "idx_sessions_expires_at" ON "sessions" USING btree ("expires_at");--> statement-breakpoint
CREATE INDEX "idx_subscription_payments_subscription_id" ON "subscription_payments" USING btree ("subscription_id");--> statement-breakpoint
CREATE INDEX "idx_subscription_payments_status" ON "subscription_payments" USING btree ("status");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_subscription_plans_months" ON "subscription_plans" USING btree ("months");--> statement-breakpoint
CREATE INDEX "idx_subscriptions_tenant_id" ON "subscriptions" USING btree ("tenant_id");--> statement-breakpoint
CREATE INDEX "idx_subscriptions_status" ON "subscriptions" USING btree ("status");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_tenant_plan_prices_tenant_id_months" ON "tenant_plan_prices" USING btree ("tenant_id","months");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_tenants_name" ON "tenants" USING btree ("name");--> statement-breakpoint
CREATE INDEX "idx_users_tenant_id" ON "users" USING btree ("tenant_id");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_users_email" ON "users" USING btree ("email");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_users_role_superadmin" ON "users" USING btree ("role") WHERE "users"."role" = 'SUPERADMIN';