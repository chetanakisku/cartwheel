import { config } from "dotenv";
import { Pool } from "pg";

config({ path: "../../.env" });

const pool = new Pool({ connectionString: process.env.DATABASE_URL });
const fullSeed = process.argv.includes("--full");
const requestedCount = process.argv.find((argument) => argument.startsWith("--products="))?.split("=")[1];
const productCount = fullSeed ? 50_000 : Number(requestedCount ?? 500);
const variantsPerProduct = 4;
const batchSize = 500;

if (!Number.isSafeInteger(productCount) || productCount < 1 || productCount > 50_000) {
  throw new Error("Product count must be an integer between 1 and 50000.");
}

const categoryNames = [
  "Clothing", "Home", "Accessories", "Footwear", "Kitchen", "Bags", "Decor", "Outdoor",
  "Beauty", "Stationery", "Lighting", "Travel", "Storage", "Textiles", "Gifts", "Dining",
  "Wellness", "Electronics", "Jewelry", "Furniture",
];
const adjectives = ["Everyday", "Weekend", "Soft", "Classic", "Lightweight", "Essential", "Modern", "Relaxed", "Simple", "Utility"];
const nouns = ["Crew Tee", "Canvas Tote", "Ceramic Cup", "Lounge Set", "Desk Tray", "Cotton Throw", "Travel Pouch", "Bottle", "Overshirt", "Market Bag"];
const brands = ["Northline", "Fieldhouse", "Common Form", "Daymark", "Small Hours", "Good Supply", "Open Road", "House Standard"];
const sizes = ["S", "M", "L", "XL"];
const colors = ["Ink", "Clay", "Olive", "Stone", "Cobalt", "Sand", "Berry", "Moss"];

type IdRow = { id: string; slug: string };

function valuesClause(rowCount: number, columnCount: number, firstParameter = 1): string {
  return Array.from({ length: rowCount }, (_, row) => {
    const parameters = Array.from({ length: columnCount }, (_, column) => `$${firstParameter + row * columnCount + column}`);
    return `(${parameters.join(", ")})`;
  }).join(", ");
}

async function insertBatch(
  statementStart: string,
  rows: unknown[][],
  columnCount: number,
): Promise<IdRow[]> {
  if (rows.length === 0) return [];
  const parameters = rows.flat();
  const statement = `${statementStart} VALUES ${valuesClause(rows.length, columnCount)}
    ON CONFLICT (slug) DO UPDATE SET
      name = EXCLUDED.name,
      description = EXCLUDED.description,
      category_id = EXCLUDED.category_id,
      brand = EXCLUDED.brand,
      status = EXCLUDED.status
    RETURNING id, slug`;
  const result = await pool.query<IdRow>(statement, parameters);
  return result.rows;
}

async function seed(): Promise<void> {
  const categoryRows = categoryNames.map((name) => [name.toLowerCase().replaceAll(" ", "-"), name]);
  const categoryResult = await pool.query<IdRow>(
    `INSERT INTO categories (slug, name) VALUES ${valuesClause(categoryRows.length, 2)}
     ON CONFLICT (slug) DO UPDATE SET name = EXCLUDED.name
     RETURNING id, slug`,
    categoryRows.flat(),
  );
  const categoryIdBySlug = new Map(categoryResult.rows.map((row) => [row.slug, row.id]));
  const productIds = new Map<string, string>();

  for (let start = 0; start < productCount; start += batchSize) {
    const rows = Array.from({ length: Math.min(batchSize, productCount - start) }, (_, offset) => {
      const number = start + offset;
      const slug = `seed-item-${String(number + 1).padStart(5, "0")}`;
      const name = `${adjectives[number % adjectives.length]} ${nouns[Math.floor(number / adjectives.length) % nouns.length]} ${number + 1}`;
      const description = `${name}, thoughtfully made for everyday use.`;
      const categoryName = categoryNames[number % categoryNames.length];
      const categoryId = categoryIdBySlug.get(categoryName.toLowerCase().replaceAll(" ", "-"));
      const brand = brands[number % brands.length];
      return [slug, name, description, categoryId, brand, "active"];
    });

    const inserted = await insertBatch(
      `INSERT INTO products (slug, name, description, category_id, brand, status)`,
      rows,
      6,
    );

    for (const row of inserted) productIds.set(row.slug, row.id);
    if ((start + rows.length) % 10_000 === 0) console.log(`Products ready: ${start + rows.length}/${productCount}`);
  }

  const variantRows: unknown[][] = [];
  const inventoryByVariant: Array<[string, number]> = [];

  async function flushVariants(): Promise<void> {
    if (variantRows.length === 0) return;
    const result = await pool.query<{ id: string; sku: string }>(
      `INSERT INTO product_variants (sku, product_id, size, color, price_cents, compare_at_cents)
       VALUES ${valuesClause(variantRows.length, 6)}
       ON CONFLICT (sku) DO UPDATE SET product_id = EXCLUDED.product_id
       RETURNING id, sku`,
      variantRows.flat(),
    );
    const bySku = new Map(result.rows.map((row) => [row.sku, row.id]));
    const inventoryRows: unknown[][] = [];
    for (const [sku, onHand] of inventoryByVariant) {
      const variantId = bySku.get(sku);
      if (variantId) inventoryRows.push([variantId, onHand, 0]);
    }
    if (inventoryRows.length > 0) {
      await pool.query(
        `INSERT INTO inventory (variant_id, on_hand, reserved) VALUES ${valuesClause(inventoryRows.length, 3)}
         ON CONFLICT (variant_id) DO NOTHING`,
        inventoryRows.flat(),
      );
    }
    variantRows.length = 0;
    inventoryByVariant.length = 0;
  }

  for (let number = 0; number < productCount; number += 1) {
    const productSlug = `seed-item-${String(number + 1).padStart(5, "0")}`;
    const productId = productIds.get(productSlug);
    if (!productId) throw new Error(`Could not resolve seeded product ${productSlug}`);
    const color = colors[number % colors.length];
    const basePrice = 2_000 + ((number * 137) % 15_000);

    for (let sizeIndex = 0; sizeIndex < variantsPerProduct; sizeIndex += 1) {
      const size = sizes[sizeIndex];
      const sku = `CW-${String(number + 1).padStart(5, "0")}-${size}`;
      const price = basePrice + sizeIndex * 100;
      variantRows.push([sku, productId, size, color, price, price + 1_000]);
      inventoryByVariant.push([sku, (number * 17 + sizeIndex * 11) % 120]);
      if (variantRows.length === 1_000) await flushVariants();
    }
    if ((number + 1) % 10_000 === 0) console.log(`Variants ready: ${(number + 1) * variantsPerProduct}/${productCount * variantsPerProduct}`);
  }
  await flushVariants();
  console.log(`Seed complete: ${productCount} products and ${productCount * variantsPerProduct} variants ensured.`);
}

try {
  await seed();
} finally {
  await pool.end();
}
