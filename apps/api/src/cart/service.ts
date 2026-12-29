import { randomUUID } from "node:crypto";
import type { AddCartItemInput, CartResponse, UpdateCartItemInput } from "@cartwheel/shared";
import { guestCartTokenSchema } from "@cartwheel/shared";
import {
  addItemToCart,
  findCartItems,
  findOrCreateGuestCartId,
  removeCartItem,
  updateCartItemQuantity,
} from "./repository.js";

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

export async function updateGuestCartItem(
  cookieToken: string | undefined,
  variantId: string,
  input: UpdateCartItemInput,
) {
  const cart = await getOrCreateGuestCart(cookieToken);
  const updated = await updateCartItemQuantity(cart.cartId, variantId, input.quantity);
  if (!updated.ok) return { ...updated, guestToken: cart.guestToken, shouldSetCookie: cart.shouldSetCookie };

  return {
    ...updated,
    response: await readCart(cart.cartId),
    guestToken: cart.guestToken,
    shouldSetCookie: cart.shouldSetCookie,
  };
}

export async function removeGuestCartItem(cookieToken: string | undefined, variantId: string) {
  const cart = await getOrCreateGuestCart(cookieToken);
  const removed = await removeCartItem(cart.cartId, variantId);
  if (!removed) return { ok: false as const, guestToken: cart.guestToken, shouldSetCookie: cart.shouldSetCookie };

  return {
    ok: true as const,
    response: await readCart(cart.cartId),
    guestToken: cart.guestToken,
    shouldSetCookie: cart.shouldSetCookie,
  };
}
