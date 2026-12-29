import {
  and,
  asc,
  desc,
  eq,
  gt,
  gte,
  lte,
  lt,
  or,
  sql,
} from "drizzle-orm";
import type { SQL } from "drizzle-orm";
import type { ProductDetailResponse, ProductListQuery } from "@cartwheel/shared";
import { db } from "../db/client.js";
import { categories, inventory, productImages, productVariants, products } from "../db/schema.js";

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
  if (query.size) {
    productConditions.push(eq(productVariants.size, query.size));
  }
  if (query.color) {
    productConditions.push(eq(productVariants.color, query.color));
  }
  if (query.minPriceCents !== undefined) {
    productConditions.push(gte(productVariants.priceCents, query.minPriceCents));
  }
  if (query.maxPriceCents !== undefined) {
    productConditions.push(lte(productVariants.priceCents, query.maxPriceCents));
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

export async function findProductDetailsBySlug(slug: string): Promise<ProductDetailResponse | null> {
  const [product] = await db
    .select({
      id: products.id,
      slug: products.slug,
      name: products.name,
      description: products.description,
      brand: products.brand,
      categorySlug: categories.slug,
      categoryName: categories.name,
    })
    .from(products)
    .leftJoin(categories, eq(categories.id, products.categoryId))
    .where(and(eq(products.slug, slug), eq(products.status, "active")))
    .limit(1);

  if (!product) return null;

  const [variantRows, images] = await Promise.all([
    db
      .select({
        id: productVariants.id,
        sku: productVariants.sku,
        size: productVariants.size,
        color: productVariants.color,
        priceCents: productVariants.priceCents,
        compareAtCents: productVariants.compareAtCents,
        onHand: inventory.onHand,
        reserved: inventory.reserved,
      })
      .from(productVariants)
      .leftJoin(inventory, eq(inventory.variantId, productVariants.id))
      .where(eq(productVariants.productId, product.id))
      .orderBy(asc(productVariants.size), asc(productVariants.color)),
    db
      .select({
        id: productImages.id,
        url: productImages.url,
        alt: productImages.alt,
        position: productImages.position,
      })
      .from(productImages)
      .where(eq(productImages.productId, product.id))
      .orderBy(asc(productImages.position), asc(productImages.id)),
  ]);

  return {
    id: product.id,
    slug: product.slug,
    name: product.name,
    description: product.description,
    brand: product.brand,
    category: product.categorySlug && product.categoryName
      ? { slug: product.categorySlug, name: product.categoryName }
      : null,
    images,
    variants: variantRows.map((variant) => {
      const onHand = variant.onHand ?? 0;
      const reserved = variant.reserved ?? 0;
      return {
        id: variant.id,
        sku: variant.sku,
        size: variant.size,
        color: variant.color,
        priceCents: variant.priceCents,
        compareAtCents: variant.compareAtCents,
        onHand,
        reserved,
        available: onHand - reserved,
      };
    }),
  };
}
