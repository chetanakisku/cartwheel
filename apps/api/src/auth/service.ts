import argon2 from "argon2";
import { randomUUID } from "node:crypto";
import type { LoginInput, RegisterInput } from "@cartwheel/shared";
import {
  createSessionForUser,
  createUserAndSession,
  deleteSession,
  findActiveSessionUser,
  findUserForLogin,
} from "./repository.js";

export const SESSION_TTL_SECONDS = 7 * 24 * 60 * 60;

export async function registerUser(input: RegisterInput) {
  const passwordHash = await argon2.hash(input.password, { type: argon2.argon2id });
  const sessionId = randomUUID();
  const expiresAt = new Date(Date.now() + SESSION_TTL_SECONDS * 1_000);

  const user = await createUserAndSession({
    name: input.name,
    email: input.email,
    passwordHash,
    sessionId,
    expiresAt,
  });

  if (!user) return null;
  return { user, sessionId };
}

export async function loginUser(input: LoginInput) {
  const user = await findUserForLogin(input.email);
  if (!user) return null;

  const passwordMatches = await argon2.verify(user.passwordHash, input.password);
  if (!passwordMatches) return null;

  const sessionId = randomUUID();
  const expiresAt = new Date(Date.now() + SESSION_TTL_SECONDS * 1_000);
  await createSessionForUser(user.id, sessionId, expiresAt);

  return {
    user: { id: user.id, name: user.name, email: user.email },
    sessionId,
  };
}

export async function getCurrentUser(sessionId: string) {
  return findActiveSessionUser(sessionId, new Date());
}

export async function logoutUser(sessionId: string): Promise<void> {
  await deleteSession(sessionId);
}
