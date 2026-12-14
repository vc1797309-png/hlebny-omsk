import { randomBytes } from "node:crypto";
import { Router, type IRouter } from "express";
import { and, desc, eq, inArray } from "drizzle-orm";
import { db, bakeryOrders, bakeryProducts } from "@workspace/db";
import {
  CreateBakeryOrderBody,
  CreateBakeryOrderResponse,
  GetBakeryOrderParams,
  GetBakeryOrderResponse,
  ListBakeryOrdersQueryParams,
  ListBakeryOrdersResponse,
  RepeatBakeryOrderParams,
  RepeatBakeryOrderResponse,
} from "@workspace/api-zod";
import { asyncRoute } from "./helpers";
import { getBakeryUser, requireBakeryUser } from "./auth";
import { findBakeryStore } from "./stores";

const router: IRouter = Router();

function createOrderNumber(): string {
  return `HO-${new Date().getFullYear()}-${randomBytes(3).toString("hex").toUpperCase()}`;
}

function formatOrderMessage(order: {
  orderNumber: string;
  fulfillmentType: "pickup" | "delivery";
  storeName: string | null;
  pickupAt: Date | null;
  deliveryAddress: string | null;
  customerName: string;
  customerPhone: string;
  items: { name: string; price: number; quantity: number }[];
  total: number;
}): string {
  const fulfillment =
    order.fulfillmentType === "pickup"
      ? `Самовывоз: ${order.storeName ?? "пекарня не выбрана"}${order.pickupAt ? `, ${new Intl.DateTimeFormat("ru-RU", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Omsk" }).format(order.pickupAt)}` : ""}`
      : `Доставка: ${order.deliveryAddress ?? "адрес не указан"}`;
  const lines = order.items.map(
    (item) => `• ${item.name} × ${item.quantity} — ${(item.price * item.quantity).toLocaleString("ru-RU")} ₽`,
  );
  return [
    `Новый заказ «Хлебный Омск» ${order.orderNumber}`,
    `${order.customerName}, ${order.customerPhone}`,
    fulfillment,
    "",
    ...lines,
    "",
    `Итого: ${order.total.toLocaleString("ru-RU")} ₽`,
  ].join("\n");
}

async function sendOrderToTelegram(message: string): Promise<"sent" | "not_configured" | "failed"> {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const chatId = process.env.TELEGRAM_CHAT_ID;
  if (!token || !chatId) return "not_configured";

  try {
    const result = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ chat_id: chatId, text: message }),
      signal: AbortSignal.timeout(8000),
    });
    return result.ok ? "sent" : "failed";
  } catch {
    return "failed";
  }
}

router.get(
  "/hlebny/orders",
  requireBakeryUser,
  asyncRoute(async (request, response) => {
    const user = getBakeryUser(request);
    const { status } = ListBakeryOrdersQueryParams.parse(request.query);
    if (!user) return response.status(401).json({ error: "Сначала войдите в аккаунт." });
    const filters = [eq(bakeryOrders.userId, user.id)];
    if (status) filters.push(eq(bakeryOrders.status, status));
    const rows = await db
      .select()
      .from(bakeryOrders)
      .where(and(...filters))
      .orderBy(desc(bakeryOrders.createdAt));
    return response.json(ListBakeryOrdersResponse.parse(rows));
  }),
);

router.post(
  "/hlebny/orders",
  asyncRoute(async (request, response) => {
    const input = CreateBakeryOrderBody.parse(request.body);
    const mergedLines = new Map<number, number>();
    for (const item of input.items) {
      mergedLines.set(item.productId, (mergedLines.get(item.productId) ?? 0) + item.quantity);
    }
    if ([...mergedLines.values()].some((quantity) => quantity > 50)) {
      return response.status(400).json({ error: "Количество одной позиции не может превышать 50." });
    }

    const store = input.fulfillmentType === "pickup" ? findBakeryStore(input.storeId) : undefined;
    if (input.fulfillmentType === "pickup" && (!store || !input.pickupAt)) {
      return response.status(400).json({ error: "Для самовывоза выберите пекарню и время." });
    }
    const pickupAt = input.fulfillmentType === "pickup" && input.pickupAt ? new Date(input.pickupAt) : null;
    if (pickupAt && (!Number.isFinite(pickupAt.getTime()) || pickupAt.getTime() <= Date.now())) {
      return response.status(400).json({ error: "Время самовывоза должно быть в будущем." });
    }
    const deliveryAddress = input.deliveryAddress?.trim() || null;
    if (input.fulfillmentType === "delivery" && (!deliveryAddress || deliveryAddress.length < 8)) {
      return response.status(400).json({ error: "Укажите полный адрес доставки по Омску." });
    }

    const requestedIds = [...mergedLines.keys()];
    const products = await db
      .select()
      .from(bakeryProducts)
      .where(inArray(bakeryProducts.id, requestedIds));
    const productById = new Map(products.map((product) => [product.id, product]));
    const orderItems = requestedIds.map((productId) => {
      const product = productById.get(productId);
      if (!product || !product.isAvailable) return null;
      return {
        productId,
        name: product.name,
        price: product.price,
        quantity: mergedLines.get(productId) ?? 1,
        weightGrams: product.weightGrams,
        imageUrl: product.imageUrl,
      };
    });
    if (orderItems.some((item) => item === null)) {
      return response.status(400).json({ error: "Одна из позиций закончилась. Обновите корзину." });
    }
    const safeItems = orderItems.filter((item): item is NonNullable<typeof item> => item !== null);
    const total = safeItems.reduce((sum, item) => sum + item.price * item.quantity, 0);
    const user = getBakeryUser(request);
    const orderNumber = createOrderNumber();
    const [created] = await db
      .insert(bakeryOrders)
      .values({
        orderNumber,
        userId: user?.id ?? null,
        status: "accepted",
        fulfillmentType: input.fulfillmentType,
        storeId: store?.id ?? null,
        storeName: store?.name ?? null,
        pickupAt,
        deliveryAddress: input.fulfillmentType === "delivery" ? deliveryAddress : null,
        customerName: input.customerName.trim(),
        customerPhone: input.customerPhone.trim(),
        customerEmail: input.customerEmail?.trim().toLocaleLowerCase("en") || null,
        comment: input.comment?.trim() || null,
        items: safeItems,
        total,
      })
      .returning();
    if (!created) return response.status(500).json({ error: "Не удалось сохранить заказ." });

    const message = formatOrderMessage(created);
    const telegramDelivery = await sendOrderToTelegram(message);
    const telegramManualUrl = `https://t.me/share/url?text=${encodeURIComponent(message)}`;
    const whatsappManualUrl = `https://wa.me/?text=${encodeURIComponent(message)}`;
    return response
      .status(201)
      .json(
        CreateBakeryOrderResponse.parse({
          order: created,
          telegramDelivery,
          telegramMessage: message,
          telegramManualUrl,
          whatsappManualUrl,
        }),
      );
  }),
);

router.get(
  "/hlebny/orders/:id",
  requireBakeryUser,
  asyncRoute(async (request, response) => {
    const { id } = GetBakeryOrderParams.parse(request.params);
    const user = getBakeryUser(request);
    const [order] = await db.select().from(bakeryOrders).where(eq(bakeryOrders.id, id)).limit(1);
    if (!order || (order.userId !== user?.id && user?.role !== "admin")) {
      return response.status(404).json({ error: "Заказ не найден." });
    }
    return response.json(GetBakeryOrderResponse.parse(order));
  }),
);

router.post(
  "/hlebny/orders/:id/repeat",
  requireBakeryUser,
  asyncRoute(async (request, response) => {
    const { id } = RepeatBakeryOrderParams.parse(request.params);
    const user = getBakeryUser(request);
    const [order] = await db.select().from(bakeryOrders).where(eq(bakeryOrders.id, id)).limit(1);
    if (!order || (order.userId !== user?.id && user?.role !== "admin")) {
      return response.status(404).json({ error: "Заказ не найден." });
    }
    const productIds = order.items.map((item) => item.productId);
    const products = productIds.length
      ? await db.select().from(bakeryProducts).where(inArray(bakeryProducts.id, productIds))
      : [];
    const productById = new Map(products.map((product) => [product.id, product]));
    const items = order.items.map((previous) => {
      const current = productById.get(previous.productId);
      return {
        productId: previous.productId,
        name: current?.name ?? previous.name,
        price: current?.price ?? previous.price,
        quantity: previous.quantity,
        imageUrl: current?.imageUrl ?? previous.imageUrl,
        isAvailable: Boolean(current?.isAvailable),
      };
    });
    return response.json(RepeatBakeryOrderResponse.parse({ items }));
  }),
);

export default router;
