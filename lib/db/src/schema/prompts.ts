import { pgTable, serial, text, timestamp, integer, boolean } from "drizzle-orm/pg-core";

export const promptsTable = pgTable("prompts", {
  id: serial("id").primaryKey(),
  mode: text("mode").notNull(),
  version: integer("version").notNull(),
  systemPrompt: text("system_prompt").notNull(),
  isActive: boolean("is_active").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export type Prompt = typeof promptsTable.$inferSelect;
