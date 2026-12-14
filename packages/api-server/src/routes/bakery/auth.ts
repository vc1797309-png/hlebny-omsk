import { randomBytes, scrypt, timingSafeEqual, createHash } from "node:crypto";
import type { NextFunction, Request, RequestHandler, Response } from "express";
import { and, eq, gt } from "drizzle-orm";
import { db, bakerySessions, bakeryUsers } from "@workspace/db";

const SESSION_COOKIE = "hlebny_session";
const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 30;
const SCRYPT_BYTES = 64;

export type BakeryUserRow = typeof bakeryUsers.$inferSelect;
export type PublicBakeryUser = Omit<BakeryUserRow, "passwordHash" | "createdAt">;
export type BakeryRequest = Request & { bakeryUser?: BakeryUserRow; bakerySessionToken?: string };

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

function derivePassword(password: string, salt: string): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(password, salt, SCRYPT_BYTES, (error, key) => {
      if (error) reject(error);
      else resolve(key as Buffer);
    });
  });
}

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16).toString("hex");
  const derived = await derivePassword(password, salt);
  return `scrypt$${salt}$${derived.toString("hex")}`;
}

export async function verifyPassword(password: string, stored: string | null): Promise<boolean> {
  if (!stored) return false;
  const [algorithm, salt, expectedHex] = stored.split("$");
  if (algorithm !== "scrypt" || !salt || !expectedHex) return false;
  const actual = await derivePassword(password, salt);
  const expected = Buffer.from(expectedHex, "hex");
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

export function publicUser(user: BakeryUserRow): PublicBakeryUser {
  return {
    id: user.id,
    email: user.email,
    login: user.login,
    displayName: user.displayName,
    role: user.role,
    phone: user.phone,
    savedAddress: user.savedAddress,
    favoriteStoreId: user.favoriteStoreId,
  };
}

export async function createSession(
  user: BakeryUserRow,
  response: Response,
): Promise<PublicBakeryUser> {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);
  await db.insert(bakerySessions).values({
    tokenHash: hashToken(token),
    userId: user.id,
    expiresAt,
  });
  response.cookie(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_TTL_MS,
  });
  return publicUser(user);
}

export async function clearSession(request: Request, response: Response): Promise<void> {
  const token = (request as BakeryRequest).cookies?.[SESSION_COOKIE] as string | undefined;
  if (token) {
    await db.delete(bakerySessions).where(eq(bakerySessions.tokenHash, hashToken(token)));
  }
  response.clearCookie(SESSION_COOKIE, { httpOnly: true, sameSite: "lax", path: "/" });
}

export const optionalBakeryAuth: RequestHandler = (request, _response, next: NextFunction) => {
  void (async () => {
    const req = request as BakeryRequest;
    const token = req.cookies?.[SESSION_COOKIE] as string | undefined;
    if (!token) return;

    const [session] = await db
      .select({ user: bakeryUsers })
      .from(bakerySessions)
      .innerJoin(bakeryUsers, eq(bakerySessions.userId, bakeryUsers.id))
      .where(
        and(
          eq(bakerySessions.tokenHash, hashToken(token)),
          gt(bakerySessions.expiresAt, new Date()),
        ),
      )
      .limit(1);
    if (session) {
      req.bakeryUser = session.user;
      req.bakerySessionToken = token;
    }
  })().then(() => next(), next);
};

export const requireBakeryUser: RequestHandler = (request, response, next) => {
  if (!(request as BakeryRequest).bakeryUser) {
    response.status(401).json({ error: "Сначала войдите в аккаунт." });
    return;
  }
  next();
};

export const requireBakeryAdmin: RequestHandler = (request, response, next) => {
  const user = (request as BakeryRequest).bakeryUser;
  if (!user) {
    response.status(401).json({ error: "Сначала войдите в аккаунт." });
    return;
  }
  if (user.role !== "admin") {
    response.status(403).json({ error: "Доступ доступен только администратору." });
    return;
  }
  next();
};

export function getBakeryUser(request: Request): BakeryUserRow | undefined {
  return (request as BakeryRequest).bakeryUser;
}
