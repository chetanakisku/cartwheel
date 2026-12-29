import { and, eq, gt } from "drizzle-orm";
import { db } from "../db/client.js";
import { sessions, users } from "../db/schema.js";

export type PublicUser = {
  id: string;
  name: string;
  email: string;
};

type CreateUserAndSessionInput = {
  name: string;
  email: string;
  passwordHash: string;
  sessionId: string;
  expiresAt: Date;
};

export type LoginUserRecord = PublicUser & { passwordHash: string };

export async function createUserAndSession(
  input: CreateUserAndSessionInput,
): Promise<PublicUser | null> {
  return db.transaction(async (transaction) => {
    const [user] = await transaction
      .insert(users)
      .values({
        name: input.name,
        email: input.email,
        passwordHash: input.passwordHash,
      })
      .onConflictDoNothing({ target: users.email })
      .returning({ id: users.id, name: users.name, email: users.email });

    if (!user) return null;

    await transaction.insert(sessions).values({
      id: input.sessionId,
      userId: user.id,
      expiresAt: input.expiresAt,
    });

    return user;
  });
}

export async function findUserForLogin(email: string): Promise<LoginUserRecord | null> {
  const [user] = await db
    .select({
      id: users.id,
      name: users.name,
      email: users.email,
      passwordHash: users.passwordHash,
    })
    .from(users)
    .where(eq(users.email, email))
    .limit(1);

  return user ?? null;
}

export async function createSessionForUser(
  userId: string,
  sessionId: string,
  expiresAt: Date,
): Promise<void> {
  await db.insert(sessions).values({ id: sessionId, userId, expiresAt });
}

export async function findActiveSessionUser(
  sessionId: string,
  now: Date,
): Promise<PublicUser | null> {
  const [user] = await db
    .select({ id: users.id, name: users.name, email: users.email })
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .where(and(eq(sessions.id, sessionId), gt(sessions.expiresAt, now)))
    .limit(1);

  return user ?? null;
}

export async function deleteSession(sessionId: string): Promise<void> {
  await db.delete(sessions).where(eq(sessions.id, sessionId));
}
