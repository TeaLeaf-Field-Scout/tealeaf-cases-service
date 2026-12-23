CREATE SEQUENCE "public"."case_business_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1;--> statement-breakpoint
CREATE SEQUENCE "public"."diagnosis_business_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1;--> statement-breakpoint
CREATE SEQUENCE "public"."disease_business_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1;--> statement-breakpoint
CREATE SEQUENCE "public"."symptom_business_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1;--> statement-breakpoint
CREATE TABLE "case_timeline_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"case_uuid" uuid NOT NULL,
	"event_type" varchar(32) NOT NULL,
	"actor_id" varchar(32) NOT NULL,
	"summary" text NOT NULL,
	"occurred_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "cases" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"case_id" varchar(32) DEFAULT 'CASE-' || lpad(nextval('case_business_id_seq')::text, 6, '0') NOT NULL,
	"referral_id" varchar(32) NOT NULL,
	"observation_id" varchar(32) NOT NULL,
	"estate_id" varchar(32) NOT NULL,
	"division_id" varchar(32) NOT NULL,
	"status" varchar(24) NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"suspected_disease_id" varchar(32),
	"latest_revision_id" uuid,
	"latest_revision_number" integer,
	"closed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "cases_case_id_unique" UNIQUE("case_id"),
	CONSTRAINT "cases_referral_id_unique" UNIQUE("referral_id")
);
--> statement-breakpoint
CREATE TABLE "catalog_drafts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"disease_uuid" uuid NOT NULL,
	"target_version" integer NOT NULL,
	"proposed_payload" jsonb NOT NULL,
	"note" text,
	"updated_by" varchar(32) NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "catalog_versions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"version_number" integer NOT NULL,
	"status" varchar(24) NOT NULL,
	"release_notes" text,
	"published_by" varchar(32),
	"published_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "catalog_versions_version_number_unique" UNIQUE("version_number")
);
--> statement-breakpoint
CREATE TABLE "diagnoses" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"diagnosis_id" varchar(32) DEFAULT 'DIAG-' || lpad(nextval('diagnosis_business_id_seq')::text, 6, '0') NOT NULL,
	"case_uuid" uuid NOT NULL,
	"confirmed_disease_uuid" uuid NOT NULL,
	"catalog_version_pinned" integer NOT NULL,
	"severity" varchar(24) NOT NULL,
	"confirmed_symptom_ids" jsonb NOT NULL,
	"clinical_findings" text NOT NULL,
	"reasoning" text,
	"recommended_action" text,
	"recorded_by" varchar(32) NOT NULL,
	"diagnosed_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "diagnoses_diagnosis_id_unique" UNIQUE("diagnosis_id"),
	CONSTRAINT "diagnoses_case_uuid_unique" UNIQUE("case_uuid")
);
--> statement-breakpoint
CREATE TABLE "disease_symptoms" (
	"disease_uuid" uuid NOT NULL,
	"symptom_uuid" uuid NOT NULL,
	CONSTRAINT "disease_symptoms_disease_uuid_symptom_uuid_pk" PRIMARY KEY("disease_uuid","symptom_uuid")
);
--> statement-breakpoint
CREATE TABLE "diseases" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"disease_id" varchar(32) DEFAULT 'DIS-' || lpad(nextval('disease_business_id_seq')::text, 6, '0') NOT NULL,
	"name" varchar(100) NOT NULL,
	"pathogen" varchar(150),
	"category" varchar(24) NOT NULL,
	"status" varchar(24) NOT NULL,
	"catalog_version" integer NOT NULL,
	"summary" text,
	"clinical_findings" text,
	"treatment_guidance" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "diseases_disease_id_unique" UNIQUE("disease_id")
);
--> statement-breakpoint
CREATE TABLE "follow_up_plans" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"diagnosis_uuid" uuid NOT NULL,
	"priority" varchar(24) NOT NULL,
	"monitoring_window" varchar(32) NOT NULL,
	"inspection_focus" text NOT NULL,
	"notes" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "follow_up_plans_diagnosis_uuid_unique" UNIQUE("diagnosis_uuid")
);
--> statement-breakpoint
CREATE TABLE "idempotency_keys" (
	"idempotency_key" varchar(128) PRIMARY KEY NOT NULL,
	"request_hash" varchar(64) NOT NULL,
	"response_status" integer,
	"response_body" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "outbox_events" (
	"event_id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"aggregate_type" varchar(32) NOT NULL,
	"aggregate_id" varchar(32) NOT NULL,
	"event_type" varchar(64) NOT NULL,
	"payload" jsonb NOT NULL,
	"status" varchar(24) DEFAULT 'pending' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"published_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "pending_referrals" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"referral_id" varchar(32) NOT NULL,
	"observation_id" varchar(32) NOT NULL,
	"estate_id" varchar(32) NOT NULL,
	"division_id" varchar(32) NOT NULL,
	"suspected_disease_id" varchar(32),
	"link_status" varchar(24) NOT NULL,
	"linked_case_id" varchar(32),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "pending_referrals_referral_id_unique" UNIQUE("referral_id")
);
--> statement-breakpoint
CREATE TABLE "processed_events" (
	"event_id" uuid NOT NULL,
	"consumer" varchar(64) NOT NULL,
	"processed_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "processed_events_event_id_consumer_pk" PRIMARY KEY("event_id","consumer")
);
--> statement-breakpoint
CREATE TABLE "symptoms" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"symptom_id" varchar(32) DEFAULT 'SYM-' || lpad(nextval('symptom_business_id_seq')::text, 6, '0') NOT NULL,
	"name" varchar(100) NOT NULL,
	"plant_part" varchar(24),
	"description" text,
	"progression_stage" varchar(24),
	"status" varchar(24) NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "symptoms_symptom_id_unique" UNIQUE("symptom_id")
);
--> statement-breakpoint
ALTER TABLE "case_timeline_events" ADD CONSTRAINT "case_timeline_events_case_uuid_cases_id_fk" FOREIGN KEY ("case_uuid") REFERENCES "public"."cases"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "catalog_drafts" ADD CONSTRAINT "catalog_drafts_disease_uuid_diseases_id_fk" FOREIGN KEY ("disease_uuid") REFERENCES "public"."diseases"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "diagnoses" ADD CONSTRAINT "diagnoses_case_uuid_cases_id_fk" FOREIGN KEY ("case_uuid") REFERENCES "public"."cases"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "diagnoses" ADD CONSTRAINT "diagnoses_confirmed_disease_uuid_diseases_id_fk" FOREIGN KEY ("confirmed_disease_uuid") REFERENCES "public"."diseases"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "disease_symptoms" ADD CONSTRAINT "disease_symptoms_disease_uuid_diseases_id_fk" FOREIGN KEY ("disease_uuid") REFERENCES "public"."diseases"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "disease_symptoms" ADD CONSTRAINT "disease_symptoms_symptom_uuid_symptoms_id_fk" FOREIGN KEY ("symptom_uuid") REFERENCES "public"."symptoms"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "follow_up_plans" ADD CONSTRAINT "follow_up_plans_diagnosis_uuid_diagnoses_id_fk" FOREIGN KEY ("diagnosis_uuid") REFERENCES "public"."diagnoses"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "case_timeline_events_case_uuid_idx" ON "case_timeline_events" USING btree ("case_uuid");--> statement-breakpoint
CREATE INDEX "cases_estate_status_idx" ON "cases" USING btree ("estate_id","status");--> statement-breakpoint
CREATE INDEX "cases_observation_id_idx" ON "cases" USING btree ("observation_id");--> statement-breakpoint
CREATE INDEX "outbox_events_status_created_at_idx" ON "outbox_events" USING btree ("status","created_at");--> statement-breakpoint
CREATE INDEX "pending_referrals_estate_id_idx" ON "pending_referrals" USING btree ("estate_id");