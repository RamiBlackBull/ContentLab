import { pgTable, serial, text, timestamp, jsonb, integer, index } from "drizzle-orm/pg-core";

export const knowledgeBaseTable = pgTable("knowledge_base", {
  id: serial("id").primaryKey(),
  type: text("type").notNull(),
  title: text("title").notNull(),
  body: text("body").notNull(),
  tags: jsonb("tags").notNull().default([]),
  source: text("source"),
  sourceFilename: text("source_filename"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export type KnowledgeBaseEntry = typeof knowledgeBaseTable.$inferSelect;

export const kbChunksTable = pgTable(
  "kb_chunks",
  {
    id: serial("id").primaryKey(),
    entryId: integer("entry_id")
      .notNull()
      .references(() => knowledgeBaseTable.id, { onDelete: "cascade" }),
    chunkIndex: integer("chunk_index").notNull(),
    text: text("text").notNull(),
    tokens: jsonb("tokens").notNull().default([]),
    embedding: jsonb("embedding").notNull().default({}),
    norm: text("norm").notNull().default("0"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({
    entryIdx: index("kb_chunks_entry_idx").on(t.entryId),
  }),
);

export type KbChunk = typeof kbChunksTable.$inferSelect;
