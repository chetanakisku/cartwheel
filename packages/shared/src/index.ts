import { z } from "zod";

export const productListQuerySchema = z.object({
  category: z.string().optional(),
  size: z.string().optional(),
  color: z.string().optional(),
  minPriceCents: z.coerce.number().int().nonnegative().optional(),
  maxPriceCents: z.coerce.number().int().nonnegative().optional(),
  cursor: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(100).default(24),
  sort: z.enum(["newest", "price-asc", "price-desc"]).default("newest"),
}).refine(
  (query) => query.minPriceCents === undefined
    || query.maxPriceCents === undefined
    || query.minPriceCents <= query.maxPriceCents,
  {
    message: "Minimum price must be less than or equal to maximum price.",
    path: ["maxPriceCents"],
  },
);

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

export const registerInputSchema = z.object({
  name: z.string().trim().min(1).max(100),
  email: z.string().trim().toLowerCase().pipe(z.email()),
  password: z.string().min(12).max(128),
});

export type RegisterInput = z.infer<typeof registerInputSchema>;

export const loginInputSchema = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email()),
  password: z.string().min(1).max(128),
});

export type LoginInput = z.infer<typeof loginInputSchema>;

export const sessionIdSchema = z.uuid();

export const guestCartTokenSchema = z.uuid();
export const cartVariantIdSchema = z.uuid();

export const addCartItemInputSchema = z.object({
  variantId: z.uuid(),
  quantity: z.number().int().min(1).max(99).default(1),
});

export type AddCartItemInput = z.infer<typeof addCartItemInputSchema>;

export const updateCartItemInputSchema = z.object({
  quantity: z.number().int().min(1).max(99),
});

export type UpdateCartItemInput = z.infer<typeof updateCartItemInputSchema>;

export type CartItemResponse = {
  variantId: string;
  productSlug: string;
  productName: string;
  sku: string;
  size: string;
  color: string;
  unitPriceCents: number;
  quantity: number;
  available: number;
};

export type CartResponse = {
  items: CartItemResponse[];
  subtotalCents: number;
};
