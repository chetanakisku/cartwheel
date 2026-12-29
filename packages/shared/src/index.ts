import { z } from "zod";

export const productListQuerySchema = z.object({
  category: z.string().optional(),
  cursor: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(100).default(24),
  sort: z.enum(["newest", "price-asc", "price-desc"]).default("newest"),
});

export type ProductListQuery = z.infer<typeof productListQuerySchema>;

export const productCursorPayloadSchema = z.discriminatedUnion("sort", [
  z.object({
    sort: z.literal("newest"),
    createdAt: z.iso.datetime(),
    id: z.uuid(),
  }),
  z.object({
    sort: z.literal("price-asc"),
    priceCents: z.number().int().nonnegative(),
    id: z.uuid(),
  }),
  z.object({
    sort: z.literal("price-desc"),
    priceCents: z.number().int().nonnegative(),
    id: z.uuid(),
  }),
]);

export type ProductCursorPayload = z.infer<typeof productCursorPayloadSchema>;

export type ProductListItem = {
  id: string;
  slug: string;
  name: string;
  brand: string;
  createdAt: string;
  priceCents: number;
  imageUrl: string | null;
};

export type ProductListResponse = {
  items: ProductListItem[];
  nextCursor: string | null;
};

export type ProductDetailVariant = {
  id: string;
  sku: string;
  size: string;
  color: string;
  priceCents: number;
  compareAtCents: number | null;
  onHand: number;
  reserved: number;
  available: number;
};

export type ProductDetailResponse = {
  id: string;
  slug: string;
  name: string;
  description: string;
  brand: string;
  category: { slug: string; name: string } | null;
  images: Array<{ id: string; url: string; alt: string; position: number }>;
  variants: ProductDetailVariant[];
};
