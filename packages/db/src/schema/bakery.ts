import {
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";

export type BakeryCategory = "bread" | "bakery" | "cakes" | "desserts" | "drinks";
export type BakeryTag = "sugar-free" | "vegan" | "bestseller" | "fresh-from-oven";
export type OrderStatus = "accepted" | "baking" | "ready" | "completed" | "cancelled";
export type ReservationStatus = "pending" | "confirmed" | "cancelled" | "completed";

export interface BakeryOrderLine {
  productId: number;
  name: string;
  price: number;
  quantity: number;
  weightGrams: number;
  imageUrl: string;
}

export const bakeryProducts = pgTable(
  "bakery_products",
  {
    id: serial("id").primaryKey(),
    name: text("name").notNull(),
    slug: text("slug").notNull(),
    category: text("category").$type<BakeryCategory>().notNull(),
    price: integer("price").notNull(),
    weightGrams: integer("weight_grams").notNull(),
    caloriesPer100: integer("calories_per_100").notNull(),
    ingredients: text("ingredients").notNull(),
    tags: jsonb("tags").$type<BakeryTag[]>().notNull().default([]),
    imageUrl: text("image_url").notNull(),
    popularity: integer("popularity").notNull().default(0),
    isAvailable: boolean("is_available").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("bakery_products_slug_unique").on(table.slug),
    index("bakery_products_category_idx").on(table.category),
    index("bakery_products_availability_idx").on(table.isAvailable),
  ],
);

export const bakeryUsers = pgTable(
  "bakery_users",
  {
    id: serial("id").primaryKey(),
    email: text("email").notNull(),
    login: text("login").notNull(),
    passwordHash: text("password_hash"),
    displayName: text("display_name").notNull(),
    role: text("role").$type<"customer" | "admin">().notNull().default("customer"),
    phone: text("phone"),
    savedAddress: text("saved_address"),
    favoriteStoreId: text("favorite_store_id"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("bakery_users_email_unique").on(table.email),
    uniqueIndex("bakery_users_login_unique").on(table.login),
  ],
);

export const bakerySessions = pgTable(
  "bakery_sessions",
  {
    id: serial("id").primaryKey(),
    tokenHash: text("token_hash").notNull(),
    userId: integer("user_id")
      .notNull()
      .references(() => bakeryUsers.id, { onDelete: "cascade" }),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("bakery_sessions_token_hash_unique").on(table.tokenHash),
    index("bakery_sessions_user_id_idx").on(table.userId),
    index("bakery_sessions_expiry_idx").on(table.expiresAt),
  ],
);

export const bakeryOrders = pgTable(
  "bakery_orders",
  {
    id: serial("id").primaryKey(),
    orderNumber: text("order_number").notNull(),
    userId: integer("user_id").references(() => bakeryUsers.id, { onDelete: "set null" }),
    status: text("status").$type<OrderStatus>().notNull().default("accepted"),
    fulfillmentType: text("fulfillment_type").$type<"pickup" | "delivery">().notNull(),
    storeId: text("store_id"),
    storeName: text("store_name"),
    pickupAt: timestamp("pickup_at", { withTimezone: true }),
    deliveryAddress: text("delivery_address"),
    customerName: text("customer_name").notNull(),
    customerPhone: text("customer_phone").notNull(),
    customerEmail: text("customer_email"),
    comment: text("comment"),
    items: jsonb("items").$type<BakeryOrderLine[]>().notNull(),
    total: integer("total").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("bakery_orders_number_unique").on(table.orderNumber),
    index("bakery_orders_user_id_idx").on(table.userId),
    index("bakery_orders_created_at_idx").on(table.createdAt),
    index("bakery_orders_status_idx").on(table.status),
  ],
);

export const bakeryReservations = pgTable(
  "bakery_reservations",
  {
    id: serial("id").primaryKey(),
    reservationNumber: text("reservation_number").notNull(),
    userId: integer("user_id").references(() => bakeryUsers.id, { onDelete: "set null" }),
    kind: text("kind").$type<"table" | "cake">().notNull(),
    storeId: text("store_id").notNull(),
    storeName: text("store_name").notNull(),
    date: text("date").notNull(),
    time: text("time").notNull(),
    guests: integer("guests").notNull(),
    comment: text("comment"),
    contactName: text("contact_name").notNull(),
    contactPhone: text("contact_phone").notNull(),
    status: text("status").$type<ReservationStatus>().notNull().default("pending"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("bakery_reservations_number_unique").on(table.reservationNumber),
    index("bakery_reservations_user_id_idx").on(table.userId),
    index("bakery_reservations_date_idx").on(table.date),
    index("bakery_reservations_status_idx").on(table.status),
  ],
);
