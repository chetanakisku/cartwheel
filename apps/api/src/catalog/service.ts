import {
  productCursorPayloadSchema,
  type ProductCursorPayload,
  type ProductDetailResponse,
  type ProductListQuery,
  type ProductListResponse,
} from "@cartwheel/shared";
import {
  findProductPageRows,
  findProductDetailsBySlug,
  type ProductCursor,
  type ProductListRow,
} from "./repository.js";

export class InvalidProductCursorError extends Error {
  constructor() {
    super("The product page cursor is invalid or belongs to a different sort order.");
    this.name = "InvalidProductCursorError";
  }
}

function decodeCursor(encoded: string, expectedSort: ProductListQuery["sort"]): ProductCursor {
  let value: unknown;

  try {
    value = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8"));
  } catch {
    throw new InvalidProductCursorError();
  }

  const parsed = productCursorPayloadSchema.safeParse(value);
  if (!parsed.success || parsed.data.sort !== expectedSort) {
    throw new InvalidProductCursorError();
  }

  if (parsed.data.sort === "newest") {
    return {
      sort: "newest",
      createdAt: new Date(parsed.data.createdAt),
      id: parsed.data.id,
    };
  }

  return parsed.data;
}

function encodeCursor(row: ProductListRow, sort: ProductListQuery["sort"]): string {
  let payload: ProductCursorPayload;

  if (sort === "newest") {
    payload = {
      sort,
      createdAt: row.createdAt.toISOString(),
      id: row.id,
    };
  } else {
    payload = {
      sort,
      priceCents: row.priceCents,
      id: row.id,
    };
  }

  return Buffer.from(JSON.stringify(payload)).toString("base64url");
}

export async function listProducts(query: ProductListQuery): Promise<ProductListResponse> {
  const after = query.cursor ? decodeCursor(query.cursor, query.sort) : undefined;
  const rows = await findProductPageRows(query, after);
  const hasMore = rows.length > query.limit;
  const items = hasMore ? rows.slice(0, query.limit) : rows;
  const lastItem = items.at(-1);

  return {
    items: items.map((item) => ({
      ...item,
      createdAt: item.createdAt.toISOString(),
    })),
    nextCursor: hasMore && lastItem ? encodeCursor(lastItem, query.sort) : null,
  };
}

export async function getProductBySlug(slug: string): Promise<ProductDetailResponse | null> {
  return findProductDetailsBySlug(slug);
}
