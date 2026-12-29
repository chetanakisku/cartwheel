import { randomUUID } from "node:crypto";
import type { AddCartItemInput, CartResponse } from "@cartwheel/shared";
import { guestCartTokenSchema } from "@cartwheel/shared";
import { addItemToCart, findCartItems, findOrCreateGuestCartId } from "./repository.js";

async function getOrCreateGuestCart(cookieToken?: string) {
  const parsedToken = guestCartTokenSchema.safeParse(cookieToken);
  const guestToken = parsedToken.success ? parsedToken.data : randomUUID();
  const cartId = await findOrCreateGuestCartId(guestToken);
  return { cartId, guestToken, shouldSetCookie: !parsedToken.success };
}

async function readCart(cartId: string): Promise<CartResponse> {
  const items = await findCartItems(cartId);
  return {
    items,
    subtotalCents: items.reduce((total, item) => total + item.unitPriceCents * item.quantity, 0),
  };
}

export async function getGuestCart(cookieToken?: string): Promise<{
  response: CartResponse;
  guestToken: string;
  shouldSetCookie: boolean;
}> {
  const cart = await getOrCreateGuestCart(cookieToken);
  return {
    response: await readCart(cart.cartId),
    guestToken: cart.guestToken,
    shouldSetCookie: cart.shouldSetCookie,
  };
}

export async function addGuestCartItem(cookieToken: string | undefined, input: AddCartItemInput) {
  const cart = await getOrCreateGuestCart(cookieToken);
  const added = await addItemToCart(cart.cartId, input.variantId, input.quantity);
  if (!added.ok) return { ...added, guestToken: cart.guestToken, shouldSetCookie: cart.shouldSetCookie };

  return {
    ...added,
    response: await readCart(cart.cartId),
    guestToken: cart.guestToken,
    shouldSetCookie: cart.shouldSetCookie,
  };
}
