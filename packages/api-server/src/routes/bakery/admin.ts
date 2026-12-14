import { Router, type IRouter } from "express";
import { desc, eq } from "drizzle-orm";
import { db, bakeryOrders, bakeryProducts, bakeryReservations } from "@workspace/db";
import {
  CreateBakeryProductBody,
  CreateBakeryProductResponse,
  DeleteBakeryProductParams,
  GetBakeryAdminSummaryResponse,
  ListBakeryAdminOrdersQueryParams,
  ListBakeryAdminOrdersResponse,
  ListBakeryAdminProductsResponse,
  ListBakeryAdminReservationsQueryParams,
  ListBakeryAdminReservationsResponse,
  UpdateBakeryOrderStatusBody,
  UpdateBakeryOrderStatusParams,
  UpdateBakeryOrderStatusResponse,
  UpdateBakeryProductBody,
  UpdateBakeryProductParams,
  UpdateBakeryProductResponse,
  UpdateBakeryReservationStatusBody,
  UpdateBakeryReservationStatusParams,
  UpdateBakeryReservationStatusResponse,
} from "@workspace/api-zod";
import { asyncRoute } from "./helpers";
import { requireBakeryAdmin } from "./auth";

const router: IRouter = Router();

router.get(
  "/hlebny/admin/summary",
  requireBakeryAdmin,
  asyncRoute(async (_request, response) => {
    const [orders, reservations] = await Promise.all([
      db.select().from(bakeryOrders),
      db.select().from(bakeryReservations),
    ]);
    const weekStart = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
    const weeklyOrders = orders.filter(
      (order) => order.createdAt >= weekStart && order.status !== "cancelled",
    );
    const topProducts = new Map<number, { productId: number; name: string; quantity: number }>();
    for (const order of weeklyOrders) {
      for (const item of order.items) {
        const current = topProducts.get(item.productId);
        topProducts.set(item.productId, {
          productId: item.productId,
          name: item.name,
          quantity: (current?.quantity ?? 0) + item.quantity,
        });
      }
    }
    return response.json(
      GetBakeryAdminSummaryResponse.parse({
        orderCount: orders.length,
        pendingOrders: orders.filter((order) => ["accepted", "baking"].includes(order.status)).length,
        reservationCount: reservations.length,
        pendingReservations: reservations.filter((reservation) => reservation.status === "pending").length,
        weeklyRevenue: weeklyOrders.reduce((sum, order) => sum + order.total, 0),
        topProducts: [...topProducts.values()].sort((a, b) => b.quantity - a.quantity).slice(0, 5),
      }),
    );
  }),
);

router.get(
  "/hlebny/admin/products",
  requireBakeryAdmin,
  asyncRoute(async (_request, response) => {
    const rows = await db.select().from(bakeryProducts).orderBy(desc(bakeryProducts.createdAt));
    return response.json(ListBakeryAdminProductsResponse.parse(rows));
  }),
);

router.post(
  "/hlebny/admin/products",
  requireBakeryAdmin,
  asyncRoute(async (request, response) => {
    const input = CreateBakeryProductBody.parse(request.body);
    const [created] = await db.insert(bakeryProducts).values(input).returning();
    if (!created) return response.status(500).json({ error: "Не удалось добавить товар." });
    return response.status(201).json(CreateBakeryProductResponse.parse(created));
  }),
);

router.patch(
  "/hlebny/admin/products/:id",
  requireBakeryAdmin,
  asyncRoute(async (request, response) => {
    const { id } = UpdateBakeryProductParams.parse(request.params);
    const input = UpdateBakeryProductBody.parse(request.body);
    if (Object.keys(input).length === 0) {
      return response.status(400).json({ error: "Укажите поля, которые нужно изменить." });
    }
    const [updated] = await db
      .update(bakeryProducts)
      .set(input)
      .where(eq(bakeryProducts.id, id))
      .returning();
    if (!updated) return response.status(404).json({ error: "Товар не найден." });
    return response.json(UpdateBakeryProductResponse.parse(updated));
  }),
);

router.delete(
  "/hlebny/admin/products/:id",
  requireBakeryAdmin,
  asyncRoute(async (request, response) => {
    const { id } = DeleteBakeryProductParams.parse(request.params);
    const [deleted] = await db
      .delete(bakeryProducts)
      .where(eq(bakeryProducts.id, id))
      .returning({ id: bakeryProducts.id });
    if (!deleted) return response.status(404).json({ error: "Товар не найден." });
    return response.status(204).end();
  }),
);

router.get(
  "/hlebny/admin/orders",
  requireBakeryAdmin,
  asyncRoute(async (request, response) => {
    const { status } = ListBakeryAdminOrdersQueryParams.parse(request.query);
    const rows = status
      ? await db
          .select()
          .from(bakeryOrders)
          .where(eq(bakeryOrders.status, status))
          .orderBy(desc(bakeryOrders.createdAt))
      : await db.select().from(bakeryOrders).orderBy(desc(bakeryOrders.createdAt));
    return response.json(ListBakeryAdminOrdersResponse.parse(rows));
  }),
);

router.patch(
  "/hlebny/admin/orders/:id/status",
  requireBakeryAdmin,
  asyncRoute(async (request, response) => {
    const { id } = UpdateBakeryOrderStatusParams.parse(request.params);
    const { status } = UpdateBakeryOrderStatusBody.parse(request.body);
    const [updated] = await db
      .update(bakeryOrders)
      .set({ status })
      .where(eq(bakeryOrders.id, id))
      .returning();
    if (!updated) return response.status(404).json({ error: "Заказ не найден." });
    return response.json(UpdateBakeryOrderStatusResponse.parse(updated));
  }),
);

router.get(
  "/hlebny/admin/reservations",
  requireBakeryAdmin,
  asyncRoute(async (request, response) => {
    const { status } = ListBakeryAdminReservationsQueryParams.parse(request.query);
    const rows = status
      ? await db
          .select()
          .from(bakeryReservations)
          .where(eq(bakeryReservations.status, status))
          .orderBy(desc(bakeryReservations.createdAt))
      : await db.select().from(bakeryReservations).orderBy(desc(bakeryReservations.createdAt));
    return response.json(ListBakeryAdminReservationsResponse.parse(rows));
  }),
);

router.patch(
  "/hlebny/admin/reservations/:id/status",
  requireBakeryAdmin,
  asyncRoute(async (request, response) => {
    const { id } = UpdateBakeryReservationStatusParams.parse(request.params);
    const { status } = UpdateBakeryReservationStatusBody.parse(request.body);
    const [updated] = await db
      .update(bakeryReservations)
      .set({ status })
      .where(eq(bakeryReservations.id, id))
      .returning();
    if (!updated) return response.status(404).json({ error: "Бронирование не найдено." });
    return response.json(UpdateBakeryReservationStatusResponse.parse(updated));
  }),
);

export default router;
