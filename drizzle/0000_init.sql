CREATE TYPE "public"."change_type" AS ENUM('phase_started', 'phase_ended', 'session_added', 'session_removed', 'session_replaced', 'session_renamed');--> statement-breakpoint
CREATE TABLE "completions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"session_id" uuid NOT NULL,
	"day" date NOT NULL,
	"done_at" timestamp,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "completions_once_per_day" UNIQUE("session_id","day"),
	CONSTRAINT "completions_time_ok" CHECK ("completions"."done_at" IS NULL OR ("completions"."done_at" >= "completions"."day"::timestamp AND "completions"."done_at" < "completions"."day"::timestamp + interval '28 hours'))
);
--> statement-breakpoint
CREATE TABLE "phase_changes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"phase_id" uuid NOT NULL,
	"type" "change_type" NOT NULL,
	"effective_day" date NOT NULL,
	"old_name" text,
	"new_name" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "phases" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"start_date" date NOT NULL,
	"end_date" date,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "phases_name_ok" CHECK (char_length(btrim("phases"."name")) BETWEEN 1 AND 60),
	CONSTRAINT "phases_dates_ok" CHECK ("phases"."end_date" IS NULL OR "phases"."end_date" >= "phases"."start_date")
);
--> statement-breakpoint
CREATE TABLE "sessions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"phase_id" uuid NOT NULL,
	"name" text NOT NULL,
	"color" smallint NOT NULL,
	"position" smallint NOT NULL,
	"active_from" date NOT NULL,
	"active_to" date,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "sessions_name_ok" CHECK (char_length(btrim("sessions"."name")) BETWEEN 1 AND 60),
	CONSTRAINT "sessions_color_ok" CHECK ("sessions"."color" BETWEEN 0 AND 9),
	CONSTRAINT "sessions_position_ok" CHECK ("sessions"."position" >= 0),
	CONSTRAINT "sessions_dates_ok" CHECK ("sessions"."active_to" IS NULL OR "sessions"."active_to" >= "sessions"."active_from")
);
--> statement-breakpoint
ALTER TABLE "completions" ADD CONSTRAINT "completions_session_id_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."sessions"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "phase_changes" ADD CONSTRAINT "phase_changes_phase_id_phases_id_fk" FOREIGN KEY ("phase_id") REFERENCES "public"."phases"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_phase_id_phases_id_fk" FOREIGN KEY ("phase_id") REFERENCES "public"."phases"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "completions_day_idx" ON "completions" USING btree ("day");--> statement-breakpoint
CREATE INDEX "phase_changes_day_idx" ON "phase_changes" USING btree ("effective_day");--> statement-breakpoint
CREATE INDEX "sessions_phase_idx" ON "sessions" USING btree ("phase_id","active_from");