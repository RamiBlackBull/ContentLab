import { pgTable, serial, text, timestamp, jsonb } from "drizzle-orm/pg-core";

export const knowledgeBaseTable = pgTable("knowledge_base", {
  id: serial("id").primaryKey(),
  type: text("type").notNull(),
  title: text("title").notNull(),
  body: text("body").notNull(),
  tags: jsonb("tags").notNull().default([]),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export type KnowledgeBaseEntry = typeof knowledgeBaseTable.$inferSelect;
