import { Router, type IRouter } from "express";
import { eq, or } from "drizzle-orm";
import { db, bakeryUsers } from "@workspace/db";
import {
  GetBakeryCurrentUserResponse,
  LoginBakeryCustomerBody,
  LoginBakeryCustomerResponse,
  LoginBakeryDemoBody,
  LoginBakeryDemoResponse,
  RegisterBakeryCustomerBody,
  RegisterBakeryCustomerResponse,
  UpdateBakeryProfileBody,
  UpdateBakeryProfileResponse,
} from "@workspace/api-zod";
import { asyncRoute } from "./helpers";
import {
  clearSession,
  createSession,
  getBakeryUser,
  hashPassword,
  publicUser,
  requireBakeryUser,
  verifyPassword,
} from "./auth";
import { findBakeryStore } from "./stores";

const router: IRouter = Router();

router.post(
  "/hlebny/auth/register",
  asyncRoute(async (request, response) => {
    const input = RegisterBakeryCustomerBody.parse(request.body);
    const email = input.email.trim().toLocaleLowerCase("en");
    const login = input.login.trim().toLocaleLowerCase("en");
    const [duplicate] = await db
      .select({ id: bakeryUsers.id })
      .from(bakeryUsers)
      .where(or(eq(bakeryUsers.email, email), eq(bakeryUsers.login, login)))
      .limit(1);
    if (duplicate) return response.status(409).json({ error: "Такой email или логин уже используется." });

    const [user] = await db
      .insert(bakeryUsers)
      .values({
        email,
        login,
        passwordHash: await hashPassword(input.password),
        displayName: input.displayName.trim(),
        phone: input.phone?.trim() || null,
      })
      .returning();
    if (!user) return response.status(500).json({ error: "Не удалось создать аккаунт." });
    const safeUser = await createSession(user, response);
    return response.status(201).json(RegisterBakeryCustomerResponse.parse({ user: safeUser }));
  }),
);

router.post(
  "/hlebny/auth/login",
  asyncRoute(async (request, response) => {
    const input = LoginBakeryCustomerBody.parse(request.body);
    const identity = input.login.trim().toLocaleLowerCase("en");
    const [user] = await db
      .select()
      .from(bakeryUsers)
      .where(or(eq(bakeryUsers.login, identity), eq(bakeryUsers.email, identity)))
      .limit(1);
    if (!user || !(await verifyPassword(input.password, user.passwordHash))) {
      return response.status(401).json({ error: "Проверьте email или логин и пароль." });
    }
    const safeUser = await createSession(user, response);
    return response.json(LoginBakeryCustomerResponse.parse({ user: safeUser }));
  }),
);

router.post(
  "/hlebny/auth/demo",
  asyncRoute(async (request, response) => {
    const { role } = LoginBakeryDemoBody.parse(request.body);
    if (process.env.NODE_ENV === "production" && process.env.DEMO_ACCOUNTS_ENABLED !== "true") {
      return response.status(403).json({ error: "Демо-вход отключён для опубликованной версии." });
    }
    const login = role === "admin" ? "demo-admin" : "demo-client";
    const email = role === "admin" ? "demo-admin@hlebny-omsk.ru" : "demo-client@hlebny-omsk.ru";
    let [user] = await db.select().from(bakeryUsers).where(eq(bakeryUsers.login, login)).limit(1);
    if (!user) {
      const [created] = await db
        .insert(bakeryUsers)
        .values({
          email,
          login,
          passwordHash: null,
          displayName: role === "admin" ? "Администратор демо-пекарни" : "Демо-клиент",
          role,
        })
        .returning();
      user = created;
    } else if (user.role !== role) {
      return response.status(409).json({ error: "Демо-аккаунт уже настроен с другой ролью." });
    }
    if (!user) return response.status(500).json({ error: "Не удалось открыть демо-аккаунт." });
    const safeUser = await createSession(user, response);
    return response.json(LoginBakeryDemoResponse.parse({ user: safeUser }));
  }),
);

router.post(
  "/hlebny/auth/logout",
  asyncRoute(async (request, response) => {
    await clearSession(request, response);
    return response.status(204).end();
  }),
);

router.get("/hlebny/auth/me", (request, response) => {
  const user = getBakeryUser(request);
  return response.json(GetBakeryCurrentUserResponse.parse({ user: user ? publicUser(user) : null }));
});

router.patch(
  "/hlebny/profile",
  requireBakeryUser,
  asyncRoute(async (request, response) => {
    const input = UpdateBakeryProfileBody.parse(request.body);
    if (Object.keys(input).length === 0) {
      return response.status(400).json({ error: "Укажите хотя бы одно поле профиля." });
    }
    if (input.favoriteStoreId && !findBakeryStore(input.favoriteStoreId)) {
      return response.status(400).json({ error: "Выберите одну из трёх пекарен." });
    }
    const current = getBakeryUser(request);
    if (!current) return response.status(401).json({ error: "Сначала войдите в аккаунт." });
    const [updated] = await db
      .update(bakeryUsers)
      .set({
        ...(input.displayName !== undefined && { displayName: input.displayName.trim() }),
        ...(input.phone !== undefined && { phone: input.phone.trim() || null }),
        ...(input.savedAddress !== undefined && { savedAddress: input.savedAddress?.trim() || null }),
        ...(input.favoriteStoreId !== undefined && { favoriteStoreId: input.favoriteStoreId }),
      })
      .where(eq(bakeryUsers.id, current.id))
      .returning();
    if (!updated) return response.status(404).json({ error: "Аккаунт не найден." });
    return response.json(UpdateBakeryProfileResponse.parse(publicUser(updated)));
  }),
);

export default router;
