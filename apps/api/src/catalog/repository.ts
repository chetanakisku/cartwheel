import {
  and,
  asc,
  desc,
  eq,
  gt,
  lt,
  or,
  sql,
} from "drizzle-orm";
import type { SQL } from "drizzle-orm";
import type { ProductListQuery } from "@cartwheel/shared";
import { db } from "../db/client.js";
import { categories, productImages, productVariants, products } from "../db/schema.js";

export type ProductCursor =
  | { sort: "newest"; createdAt: Date; id: string }
  | { sort: "price-asc" | "price-desc"; priceCents: number; id: string };

export type ProductListRow = {
  id: string;
  slug: string;
  name: string;
  brand: string;
  createdAt: Date;
  priceCents: number;
  imageUrl: string | null;
};

/** Fetch one page plus one extra row so the service can tell if another page exists. */
export async function findProductPageRows(
  query: ProductListQuery,
  after?: ProductCursor,
): Promise<ProductListRow[]> {
  const productConditions = [eq(products.status, "active")];

  if (query.category) {
    productConditions.push(eq(categories.slug, query.category));
  }

  const catalog = db
    .select({
      id: products.id,
      slug: products.slug,
      name: products.name,
      brand: products.brand,
      createdAt: products.createdAt,
      priceCents: sql<number>`min(${productVariants.priceCents})::int`.mapWith(Number).as("priceCents"),
      imageUrl: sql<string | null>`(
        select ${productImages.url}
        from ${productImages}
        where ${productImages.productId} = ${products.id}
        order by ${productImages.position} asc, ${productImages.id} asc
        limit 1
      )`.as("imageUrl"),
    })
    .from(products)
    .innerJoin(productVariants, eq(productVariants.productId, products.id))
    .leftJoin(categories, eq(categories.id, products.categoryId))
    .where(and(...productConditions))
    .groupBy(products.id)
    .as("catalog");

  const pageConditions: SQL[] = [];

  if (after) {
    if (after.sort !== query.sort) {
      throw new Error("Cursor sort does not match the requested sort.");
    }

    if (after.sort === "newest") {
      pageConditions.push(
        or(
          lt(catalog.createdAt, after.createdAt),
          and(eq(catalog.createdAt, after.createdAt), lt(catalog.id, after.id)),
        )!,
      );
    } else if (after.sort === "price-asc") {
      pageConditions.push(
        or(
          gt(catalog.priceCents, after.priceCents),
          and(eq(catalog.priceCents, after.priceCents), gt(catalog.id, after.id)),
        )!,
      );
    } else {
      pageConditions.push(
        or(
          lt(catalog.priceCents, after.priceCents),
          and(eq(catalog.priceCents, after.priceCents), lt(catalog.id, after.id)),
        )!,
      );
    }
  }

  const primaryOrder = query.sort === "newest"
    ? desc(catalog.createdAt)
    : query.sort === "price-asc"
      ? asc(catalog.priceCents)
      : desc(catalog.priceCents);
  const idOrder = query.sort === "price-asc" ? asc(catalog.id) : desc(catalog.id);

  return db
    .select()
    .from(catalog)
    .where(and(...pageConditions))
    .orderBy(primaryOrder, idOrder)
    .limit(query.limit + 1);
}
