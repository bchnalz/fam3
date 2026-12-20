import { sql } from "drizzle-orm";
import {
  bigserial, boolean, check, index, integer, jsonb, pgEnum, pgTable, primaryKey, smallint, text, timestamp, uniqueIndex, uuid,
} from "drizzle-orm/pg-core";

/**
 * Database schema. Shapes follow GEDCOM's model (individuals, families,
 * events) so GEDCOM import/export is lossless, but stored relationally.
 *
 * User accounts live in Neon Auth's `neon_auth` schema; we only store the
 * user id (text) here.
 */

export const sexEnum = pgEnum("sex", ["L", "P", "U"]);
export const roleEnum = pgEnum("tree_role", ["owner", "editor", "viewer"]);
export const dateQualifierEnum = pgEnum("date_qualifier", ["exact", "year", "about", "before", "after", "unknown"]);
export const parentKindEnum = pgEnum("parent_kind", ["biological", "adopted", "step", "foster"]);
export const unionStatusEnum = pgEnum("union_status", ["married", "divorced", "widowed"]);
export const linkStatusEnum = pgEnum("link_status", ["pending", "approved", "rejected", "revoked"]);

const timestamps = {
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
};

export const trees = pgTable(
  "trees",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: text("name").notNull(),
    ownerId: text("owner_id").notNull(),
    /** Shareable Family Code, e.g. FAM-7K2Q-9XD. Rotating it invalidates the old one. */
    code: text("code").notNull(),
    ...timestamps,
  },
  (t) => [uniqueIndex("trees_code_idx").on(t.code), index("trees_owner_idx").on(t.ownerId)],
);

export const treeMembers = pgTable(
  "tree_members",
  {
    treeId: uuid("tree_id").notNull().references(() => trees.id, { onDelete: "cascade" }),
    userId: text("user_id").notNull(),
    role: roleEnum("role").notNull().default("viewer"),
    /** The person record that represents this user in the tree ("Ini saya"). */
    selfPersonId: uuid("self_person_id"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.treeId, t.userId] }), index("tree_members_user_idx").on(t.userId)],
);

export const persons = pgTable(
  "persons",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    treeId: uuid("tree_id").notNull().references(() => trees.id, { onDelete: "cascade" }),
    title: text("title"),
    givenName: text("given_name").notNull(),
    surname: text("surname"),
    nickname: text("nickname"),
    sex: sexEnum("sex").notNull().default("U"),
    birthYear: smallint("birth_year"),
    birthQualifier: dateQualifierEnum("birth_qualifier").notNull().default("year"),
    birthPlace: text("birth_place"),
    isDeceased: boolean("is_deceased").notNull().default(false),
    deathYear: smallint("death_year"),
    burialPlace: text("burial_place"),
    domicile: text("domicile"),
    photoUrl: text("photo_url"),
    notes: text("notes"),
    claimedByUserId: text("claimed_by_user_id"),
    createdBy: text("created_by").notNull(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
    ...timestamps,
  },
  (t) => [
    index("persons_tree_idx").on(t.treeId).where(sql`${t.deletedAt} is null`),
    check("persons_birth_year_range", sql`${t.birthYear} is null or ${t.birthYear} between 1000 and 2200`),
    check("persons_death_after_birth", sql`${t.deathYear} is null or ${t.birthYear} is null or ${t.deathYear} >= ${t.birthYear}`),
  ],
);

export const unions = pgTable(
  "unions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    treeId: uuid("tree_id").notNull().references(() => trees.id, { onDelete: "cascade" }),
    partnerA: uuid("partner_a").notNull().references(() => persons.id, { onDelete: "cascade" }),
    partnerB: uuid("partner_b").notNull().references(() => persons.id, { onDelete: "cascade" }),
    status: unionStatusEnum("status").notNull().default("married"),
    startYear: smallint("start_year"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("unions_tree_idx").on(t.treeId), check("unions_distinct", sql`${t.partnerA} <> ${t.partnerB}`)],
);

export const parentChild = pgTable(
  "parent_child",
  {
    treeId: uuid("tree_id").notNull().references(() => trees.id, { onDelete: "cascade" }),
    childId: uuid("child_id").notNull().references(() => persons.id, { onDelete: "cascade" }),
    parentId: uuid("parent_id").notNull().references(() => persons.id, { onDelete: "cascade" }),
    kind: parentKindEnum("kind").notNull().default("biological"),
  },
  (t) => [
    primaryKey({ columns: [t.childId, t.parentId] }),
    index("parent_child_tree_idx").on(t.treeId),
    check("parent_child_distinct", sql`${t.childId} <> ${t.parentId}`),
  ],
);

/**
 * "These two records in two trees are the same human." Created by one family
 * with a Family Code, approved by the other. Nothing is copied: each family
 * keeps its own record, and revoking the link disconnects the trees again.
 */
export const personLinks = pgTable(
  "person_links",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    fromTreeId: uuid("from_tree_id").notNull().references(() => trees.id, { onDelete: "cascade" }),
    fromPersonId: uuid("from_person_id").notNull().references(() => persons.id, { onDelete: "cascade" }),
    toTreeId: uuid("to_tree_id").notNull().references(() => trees.id, { onDelete: "cascade" }),
    toPersonId: uuid("to_person_id").notNull().references(() => persons.id, { onDelete: "cascade" }),
    status: linkStatusEnum("status").notNull().default("pending"),
    score: integer("score"),
    requestedBy: text("requested_by").notNull(),
    decidedBy: text("decided_by"),
    decidedAt: timestamp("decided_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("person_links_to_tree_idx").on(t.toTreeId, t.status),
    index("person_links_from_tree_idx").on(t.fromTreeId, t.status),
    check("person_links_distinct_trees", sql`${t.fromTreeId} <> ${t.toTreeId}`),
    // A person can be in at most one live link per direction; stops double requests racing in.
    uniqueIndex("person_links_live_from_idx")
      .on(t.fromPersonId, t.toTreeId)
      .where(sql`${t.status} in ('pending', 'approved')`),
    uniqueIndex("person_links_live_to_idx")
      .on(t.toPersonId, t.fromTreeId)
      .where(sql`${t.status} in ('pending', 'approved')`),
  ],
);

/** Append-only audit log; the basis of history and undo. */
export const changeLog = pgTable(
  "change_log",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    treeId: uuid("tree_id").notNull().references(() => trees.id, { onDelete: "cascade" }),
    actorUserId: text("actor_user_id").notNull(),
    action: text("action").notNull(),
    entity: text("entity").notNull(),
    entityId: text("entity_id").notNull(),
    before: jsonb("before"),
    after: jsonb("after"),
    at: timestamp("at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("change_log_tree_idx").on(t.treeId, t.at)],
);

/** Sliding-window counters for abuse limits (code guessing, request spam). */
export const rateEvents = pgTable(
  "rate_events",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    key: text("key").notNull(),
    at: timestamp("at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("rate_events_key_idx").on(t.key, t.at)],
);

export type TreeRow = typeof trees.$inferSelect;
export type PersonRow = typeof persons.$inferSelect;
