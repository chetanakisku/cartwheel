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
