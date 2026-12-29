import type { FastifyPluginAsync, FastifyReply } from "fastify";
import { loginInputSchema, registerInputSchema, sessionIdSchema } from "@cartwheel/shared";
import { getCurrentUser, loginUser, logoutUser, registerUser, SESSION_TTL_SECONDS } from "../auth/service.js";

function attachSessionCookie(reply: FastifyReply, sessionId: string): void {
  reply.setCookie("cartwheel_session", sessionId, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_TTL_SECONDS,
  });
}

export const authRoutes: FastifyPluginAsync = async (app) => {
  app.post("/auth/register", async (request, reply) => {
    const parsedBody = registerInputSchema.safeParse(request.body);

    if (!parsedBody.success) {
      return reply.code(400).send({
        error: "Invalid registration details.",
        details: parsedBody.error.issues.map((issue) => ({
          field: issue.path.join("."),
          message: issue.message,
        })),
      });
    }

    const result = await registerUser(parsedBody.data);
    if (!result) {
      return reply.code(409).send({ error: "An account with this email already exists." });
    }

    attachSessionCookie(reply, result.sessionId);

    return reply.code(201).send({ user: result.user });
  });

  app.post("/auth/login", async (request, reply) => {
    const parsedBody = loginInputSchema.safeParse(request.body);

    if (!parsedBody.success) {
      return reply.code(400).send({
        error: "Invalid login details.",
        details: parsedBody.error.issues.map((issue) => ({
          field: issue.path.join("."),
          message: issue.message,
        })),
      });
    }

    const result = await loginUser(parsedBody.data);
    if (!result) {
      return reply.code(401).send({ error: "Email or password is incorrect." });
    }

    attachSessionCookie(reply, result.sessionId);
    return reply.code(200).send({ user: result.user });
  });

  app.get("/auth/me", async (request, reply) => {
    const parsedSessionId = sessionIdSchema.safeParse(request.cookies.cartwheel_session);
    if (!parsedSessionId.success) {
      reply.clearCookie("cartwheel_session", { path: "/" });
      return reply.code(401).send({ error: "You are not logged in." });
    }

    const user = await getCurrentUser(parsedSessionId.data);
    if (!user) {
      reply.clearCookie("cartwheel_session", { path: "/" });
      return reply.code(401).send({ error: "Your session has expired. Please log in again." });
    }

    return reply.code(200).send({ user });
  });

  app.post("/auth/logout", async (request, reply) => {
    const parsedSessionId = sessionIdSchema.safeParse(request.cookies.cartwheel_session);
    if (parsedSessionId.success) {
      await logoutUser(parsedSessionId.data);
    }

    reply.clearCookie("cartwheel_session", { path: "/" });
    return reply.code(204).send();
  });
};
