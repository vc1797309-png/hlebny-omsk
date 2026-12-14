import { Router, type IRouter } from "express";
import { desc, eq } from "drizzle-orm";
import { db, bakeryReservations } from "@workspace/db";
import {
  CreateBakeryReservationBody,
  CreateBakeryReservationResponse,
  ListBakeryReservationsResponse,
} from "@workspace/api-zod";
import { asyncRoute } from "./helpers";
import { getBakeryUser, requireBakeryUser } from "./auth";
import { findBakeryStore } from "./stores";

const router: IRouter = Router();

function formatOmskDate(date: Date): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Omsk",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
}

router.get(
  "/hlebny/reservations",
  requireBakeryUser,
  asyncRoute(async (request, response) => {
    const user = getBakeryUser(request);
    if (!user) return response.status(401).json({ error: "Сначала войдите в аккаунт." });
    const rows = await db
      .select()
      .from(bakeryReservations)
      .where(eq(bakeryReservations.userId, user.id))
      .orderBy(desc(bakeryReservations.createdAt));
    return response.json(ListBakeryReservationsResponse.parse(rows));
  }),
);

router.post(
  "/hlebny/reservations",
  asyncRoute(async (request, response) => {
    const input = CreateBakeryReservationBody.parse(request.body);
    const store = findBakeryStore(input.storeId);
    if (!store) return response.status(400).json({ error: "Выберите одну из трёх пекарен Омска." });
    const date = input.date.toISOString().slice(0, 10);
    if (date < formatOmskDate(new Date())) {
      return response.status(400).json({ error: "Выберите сегодняшнюю или будущую дату." });
    }
    const [reservation] = await db
      .insert(bakeryReservations)
      .values({
        reservationNumber: `HO-B-${Date.now().toString(36).toUpperCase()}`,
        userId: getBakeryUser(request)?.id ?? null,
        kind: input.kind,
        storeId: store.id,
        storeName: store.name,
        date,
        time: input.time,
        guests: input.guests,
        comment: input.comment?.trim() || null,
        contactName: input.contactName.trim(),
        contactPhone: input.contactPhone.trim(),
        status: "pending",
      })
      .returning();
    if (!reservation) return response.status(500).json({ error: "Не удалось сохранить бронь." });
    return response
      .status(201)
      .json(CreateBakeryReservationResponse.parse(reservation));
  }),
);

export default router;
