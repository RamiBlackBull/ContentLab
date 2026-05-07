import { pgTable, serial, text, timestamp, integer, jsonb } from "drizzle-orm/pg-core";

export const generationsTable = pgTable("generations", {
  id: serial("id").primaryKey(),
  userId: integer("user_id").notNull(),
  mode: text("mode").notNull(),
  variations: integer("variations").notNull(),
  inputs: jsonb("inputs").notNull(),
  output: jsonb("output").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export type Generation = typeof generationsTable.$inferSelect;
