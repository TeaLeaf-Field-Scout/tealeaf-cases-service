ALTER TABLE "idempotency_keys" ADD COLUMN "operation" varchar(128) NOT NULL;--> statement-breakpoint
ALTER TABLE "idempotency_keys" ADD COLUMN "actor_id" varchar(32) NOT NULL;