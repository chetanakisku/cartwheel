import type { FastifyPluginAsync, FastifyReply } from "fastify";
import { addCartItemInputSchema } from "@cartwheel/shared";
import { addGuestCartItem, getGuestCart } from "../cart/service.js";

const GUEST_CART_TTL_SECONDS = 30 * 24 * 60 * 60;

export const cartRoutes: FastifyPluginAsync = async (app) => {
  function setGuestCookie(reply: FastifyReply, token: string) {
    reply.setCookie("cartwheel_guest", token, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: GUEST_CART_TTL_SECONDS,
    });
  }

  app.get("/cart", async (request, reply) => {
    const result = await getGuestCart(request.cookies.cartwheel_guest);

    if (result.shouldSetCookie) setGuestCookie(reply, result.guestToken);

    return reply.code(200).send(result.response);
  });

  app.post("/cart/items", async (request, reply) => {
    const parsed = addCartItemInputSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: "Invalid cart item.", issues: parsed.error.issues });
    }

    const result = await addGuestCartItem(request.cookies.cartwheel_guest, parsed.data);
    if (result.shouldSetCookie) setGuestCookie(reply, result.guestToken);
    if (!result.ok) {
      if (result.reason === "variant_not_found") {
        return reply.code(404).send({ error: "Active product variant not found." });
      }
      return reply.code(409).send({ error: "Requested quantity is not available." });
    }

    return reply.code(200).send(result.response);
  });
};
