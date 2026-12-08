CREATE TABLE "queue_entry" (
	"id" text PRIMARY KEY NOT NULL,
	"event_id" text NOT NULL,
	"user_id" text NOT NULL,
	"position" integer NOT NULL,
	"status" text DEFAULT 'waiting' NOT NULL,
	"released_at" timestamp with time zone,
	"hold_expires_at" timestamp with time zone,
	"ended_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "queue_event_position_unique" UNIQUE("event_id","position")
);
--> statement-breakpoint
ALTER TABLE "event" ADD COLUMN "opens_at" timestamp with time zone DEFAULT now() NOT NULL;--> statement-breakpoint
ALTER TABLE "event" ADD COLUMN "release_rate" integer DEFAULT 50 NOT NULL;--> statement-breakpoint
ALTER TABLE "event" ADD COLUMN "queue_paused" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "event" ADD COLUMN "queue_counter" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "event" ADD COLUMN "released_until" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "registration" ADD COLUMN "user_id" text;--> statement-breakpoint
ALTER TABLE "queue_entry" ADD CONSTRAINT "queue_entry_event_id_event_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."event"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "queue_entry" ADD CONSTRAINT "queue_entry_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "queue_one_active_per_user" ON "queue_entry" USING btree ("event_id","user_id") WHERE "queue_entry"."status" in ('waiting', 'holding');--> statement-breakpoint
CREATE INDEX "queue_event_status_idx" ON "queue_entry" USING btree ("event_id","status","position");--> statement-breakpoint
ALTER TABLE "registration" ADD CONSTRAINT "registration_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "registration_user_idx" ON "registration" USING btree ("user_id");--> statement-breakpoint
ALTER TABLE "registration" ADD CONSTRAINT "registration_event_user_unique" UNIQUE("event_id","user_id");--> statement-breakpoint
ALTER TABLE "event" ADD CONSTRAINT "event_release_rate_positive" CHECK ("event"."release_rate" > 0);