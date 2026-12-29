import { and, eq } from "drizzle-orm";
import { db } from "../db/client.js";
import { cartItems, carts, inventory, productVariants, products } from "../db/schema.js";

export async function findOrCreateGuestCartId(guestToken: string): Promise<string> {
  const [existingCart] = await db
    .select({ id: carts.id })
    .from(carts)
    .where(eq(carts.guestToken, guestToken))
    .limit(1);

  if (existingCart) return existingCart.id;

  const [createdCart] = await db
    .insert(carts)
    .values({ guestToken })
    .onConflictDoNothing()
    .returning({ id: carts.id });

  if (createdCart) return createdCart.id;

  // A parallel request may have created this same guest cart first.
  const [cartCreatedByAnotherRequest] = await db
    .select({ id: carts.id })
    .from(carts)
    .where(eq(carts.guestToken, guestToken))
    .limit(1);

  if (!cartCreatedByAnotherRequest) throw new Error("Could not create or find the guest cart.");
  return cartCreatedByAnotherRequest.id;
}

export async function findCartItems(cartId: string) {
  const rows = await db
    .select({
      variantId: productVariants.id,
      productSlug: products.slug,
      productName: products.name,
      sku: productVariants.sku,
      size: productVariants.size,
      color: productVariants.color,
      unitPriceCents: productVariants.priceCents,
      quantity: cartItems.qty,
      onHand: inventory.onHand,
      reserved: inventory.reserved,
    })
    .from(cartItems)
    .innerJoin(productVariants, eq(productVariants.id, cartItems.variantId))
    .innerJoin(products, and(eq(products.id, productVariants.productId), eq(products.status, "active")))
    .leftJoin(inventory, eq(inventory.variantId, productVariants.id))
    .where(eq(cartItems.cartId, cartId))
    .orderBy(products.name, productVariants.size, productVariants.color);

  return rows.map((row) => ({
    variantId: row.variantId,
    productSlug: row.productSlug,
    productName: row.productName,
    sku: row.sku,
    size: row.size,
    color: row.color,
    unitPriceCents: row.unitPriceCents,
    quantity: row.quantity,
    available: Math.max(0, (row.onHand ?? 0) - (row.reserved ?? 0)),
  }));
}

export async function addItemToCart(cartId: string, variantId: string, quantity: number): Promise<
  { ok: true } | { ok: false; reason: "variant_not_found" | "out_of_stock" }
> {
  return db.transaction(async (tx) => {
    const [variant] = await tx
      .select({ id: productVariants.id })
      .from(productVariants)
      .innerJoin(products, and(eq(products.id, productVariants.productId), eq(products.status, "active")))
      .where(eq(productVariants.id, variantId))
      .limit(1);

    if (!variant) return { ok: false, reason: "variant_not_found" };

    // Lock inventory while checking stock so two simultaneous additions cannot both oversell it.
    const [stock] = await tx
      .select({ onHand: inventory.onHand, reserved: inventory.reserved })
      .from(inventory)
      .where(eq(inventory.variantId, variantId))
      .for("update");

    if (!stock) return { ok: false, reason: "out_of_stock" };

    const [existingItem] = await tx
      .select({ quantity: cartItems.qty })
      .from(cartItems)
      .where(and(eq(cartItems.cartId, cartId), eq(cartItems.variantId, variantId)))
      .limit(1);

    const nextQuantity = (existingItem?.quantity ?? 0) + quantity;
    const available = stock.onHand - stock.reserved;
    if (nextQuantity > available || nextQuantity > 99) return { ok: false, reason: "out_of_stock" };

    if (existingItem) {
      await tx
        .update(cartItems)
        .set({ qty: nextQuantity })
        .where(and(eq(cartItems.cartId, cartId), eq(cartItems.variantId, variantId)));
    } else {
      await tx.insert(cartItems).values({ cartId, variantId, qty: nextQuantity });
    }

    await tx.update(carts).set({ updatedAt: new Date() }).where(eq(carts.id, cartId));
    return { ok: true };
  });
}

export async function updateCartItemQuantity(cartId: string, variantId: string, quantity: number): Promise<
  { ok: true } | { ok: false; reason: "item_not_found" | "out_of_stock" }
> {
  return db.transaction(async (tx) => {
    const [existingItem] = await tx
      .select({ variantId: cartItems.variantId })
      .from(cartItems)
      .where(and(eq(cartItems.cartId, cartId), eq(cartItems.variantId, variantId)))
      .limit(1);

    if (!existingItem) return { ok: false, reason: "item_not_found" };

    const [stock] = await tx
      .select({ onHand: inventory.onHand, reserved: inventory.reserved })
      .from(inventory)
      .where(eq(inventory.variantId, variantId))
      .for("update");

    if (!stock || quantity > stock.onHand - stock.reserved) return { ok: false, reason: "out_of_stock" };

    await tx
      .update(cartItems)
      .set({ qty: quantity })
      .where(and(eq(cartItems.cartId, cartId), eq(cartItems.variantId, variantId)));
    await tx.update(carts).set({ updatedAt: new Date() }).where(eq(carts.id, cartId));
    return { ok: true };
  });
}

export async function removeCartItem(cartId: string, variantId: string): Promise<boolean> {
  const [deletedItem] = await db
    .delete(cartItems)
    .where(and(eq(cartItems.cartId, cartId), eq(cartItems.variantId, variantId)))
    .returning({ variantId: cartItems.variantId });

  if (!deletedItem) return false;
  await db.update(carts).set({ updatedAt: new Date() }).where(eq(carts.id, cartId));
  return true;
}
