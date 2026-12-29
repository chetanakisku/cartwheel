import type { ProductDetailResponse } from "@cartwheel/shared";
import { notFound } from "next/navigation";

function formatPrice(priceCents: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
  }).format(priceCents / 100);
}

export default async function ProductDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const apiUrl = new URL(`/products/${encodeURIComponent(slug)}`, process.env.CARTWHEEL_API_URL ?? "http://127.0.0.1:4000");

  let response: Response;
  try {
    response = await fetch(apiUrl, { cache: "no-store" });
  } catch {
    return (
      <main className="detail-message">
        <p className="eyebrow">Cartwheel</p>
        <h1>Catalog unavailable</h1>
        <p>Could not reach the catalog API. Check that the API server is running.</p>
        <a href="/">Back to the collection</a>
      </main>
    );
  }

  if (response.status === 404) notFound();
  if (!response.ok) {
    return (
      <main className="detail-message">
        <p className="eyebrow">Cartwheel</p>
        <h1>Product unavailable</h1>
        <p>The catalog API returned status {response.status}.</p>
        <a href="/">Back to the collection</a>
      </main>
    );
  }

  const product = await response.json() as ProductDetailResponse;
  const firstImage = product.images[0];
  const sizes = Array.from(new Set(product.variants.map((variant) => variant.size)));
  const colors = Array.from(new Set(product.variants.map((variant) => variant.color)));
  const lowestPrice = product.variants.length > 0
    ? Math.min(...product.variants.map((variant) => variant.priceCents))
    : null;

  return (
    <main>
      <header className="site-header">
        <a className="wordmark" href="/" aria-label="Cartwheel home">cartwheel</a>
        <a className="bag-button" href="/">Back to collection</a>
      </header>

      <section className="product-detail">
        <div className="detail-art">
          {firstImage ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={firstImage.url} alt={firstImage.alt || product.name} />
          ) : (
            <span>{product.brand}</span>
          )}
        </div>

        <div className="detail-copy">
          {product.category && <p className="eyebrow">{product.category.name}</p>}
          <p className="product-brand">{product.brand}</p>
          <h1>{product.name}</h1>
          <p className="detail-price">{lowestPrice === null ? "Price unavailable" : formatPrice(lowestPrice)}</p>
          <p className="detail-description">{product.description}</p>

          <div className="variant-group">
            <h2>Sizes</h2>
            <div className="variant-list">
              {sizes.map((size) => <span className="variant-chip" key={size}>{size}</span>)}
            </div>
          </div>

          <div className="variant-group">
            <h2>Colors</h2>
            <div className="variant-list">
              {colors.map((color) => <span className="variant-chip" key={color}>{color}</span>)}
            </div>
          </div>

          <p className="stock-note">
            {product.variants.some((variant) => variant.available > 0)
              ? "In stock"
              : "Currently out of stock"}
          </p>
        </div>
      </section>
    </main>
  );
}
