/**
 * The 4 tables of the ERD. Days and times are read as strings.
 *
 * The exclusion constraint `phases_no_overlap` cannot be written here: it lives
 * in the custom migration `drizzle/0001_phases_no_overlap.sql`.
 */
import { sql } from "drizzle-orm";
import {
  check,
  date,
  index,
  pgEnum,
  pgTable,
  smallint,
  text,
  timestamp,
  unique,
  uuid,
} from "drizzle-orm/pg-core";

export const changeType = pgEnum("change_type", [
  "phase_started",
  "phase_ended",
  "session_added",
  "session_removed",
  "session_replaced",
  "session_renamed",
]);

const id = () => uuid("id").primaryKey().defaultRandom();

const createdAt = () =>
  timestamp("created_at", { withTimezone: true, mode: "string" })
    .notNull()
    .defaultNow();

export const phases = pgTable(
  "phases",
  {
    id: id(),
    name: text("name").notNull(),
    startDate: date("start_date", { mode: "string" }).notNull(),
    /** Last day, included. Null = open. */
    endDate: date("end_date", { mode: "string" }),
    createdAt: createdAt(),
  },
  (t) => [
    check(
      "phases_name_ok",
      sql`char_length(btrim(${t.name})) BETWEEN 1 AND 60`,
    ),
    check(
      "phases_dates_ok",
      sql`${t.endDate} IS NULL OR ${t.endDate} >= ${t.startDate}`,
    ),
  ],
);

export const sessions = pgTable(
  "sessions",
  {
    id: id(),
    phaseId: uuid("phase_id")
      .notNull()
      .references(() => phases.id, { onDelete: "restrict" }),
    name: text("name").notNull(),
    color: smallint("color").notNull(),
    position: smallint("position").notNull(),
    activeFrom: date("active_from", { mode: "string" }).notNull(),
    /** Last day in the list, included. Null = still there. */
    activeTo: date("active_to", { mode: "string" }),
    createdAt: createdAt(),
  },
  (t) => [
    check(
      "sessions_name_ok",
      sql`char_length(btrim(${t.name})) BETWEEN 1 AND 60`,
    ),
    check("sessions_color_ok", sql`${t.color} BETWEEN 0 AND 9`),
    check("sessions_position_ok", sql`${t.position} >= 0`),
    check(
      "sessions_dates_ok",
      sql`${t.activeTo} IS NULL OR ${t.activeTo} >= ${t.activeFrom}`,
    ),
    index("sessions_phase_idx").on(t.phaseId, t.activeFrom),
  ],
);

export const completions = pgTable(
  "completions",
  {
    id: id(),
    sessionId: uuid("session_id")
      .notNull()
      .references(() => sessions.id, { onDelete: "restrict" }),
    /** The day it counts for */
    day: date("day", { mode: "string" }).notNull(),
    /** Local date and time of the check. Null = unknown. */
    doneAt: timestamp("done_at", { mode: "string" }),
    createdAt: createdAt(),
  },
  (t) => [
    unique("completions_once_per_day").on(t.sessionId, t.day),
    check(
      "completions_time_ok",
      sql`${t.doneAt} IS NULL OR (${t.doneAt} >= ${t.day}::timestamp AND ${t.doneAt} < ${t.day}::timestamp + interval '28 hours')`,
    ),
    index("completions_day_idx").on(t.day),
  ],
);

export const phaseChanges = pgTable(
  "phase_changes",
  {
    id: id(),
    phaseId: uuid("phase_id")
      .notNull()
      .references(() => phases.id, { onDelete: "restrict" }),
    type: changeType("type").notNull(),
    effectiveDay: date("effective_day", { mode: "string" }).notNull(),
    oldName: text("old_name"),
    newName: text("new_name"),
    createdAt: createdAt(),
  },
  (t) => [index("phase_changes_day_idx").on(t.effectiveDay)],
);
