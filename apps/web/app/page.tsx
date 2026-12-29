import type { ProductListResponse } from "@cartwheel/shared";

type PageSearchParams = {
  category?: string | string[];
  color?: string | string[];
  cursor?: string | string[];
  maxPriceDollars?: string | string[];
  minPriceDollars?: string | string[];
  size?: string | string[];
  sort?: string | string[];
};

const categories = [
  { label: "All", slug: undefined },
  { label: "Clothing", slug: "clothing" },
  { label: "Home", slug: "home" },
  { label: "Accessories", slug: "accessories" },
  { label: "Footwear", slug: "footwear" },
];

const sortOptions = [
  { label: "Newest", value: "newest" },
  { label: "Price: low to high", value: "price-asc" },
  { label: "Price: high to low", value: "price-desc" },
] as const;
const sizes = ["S", "M", "L", "XL"];
const colors = ["Ink", "Clay", "Olive", "Stone", "Cobalt", "Sand", "Berry", "Moss"];

function oneValue(value: string | string[] | undefined): string | undefined {
  return typeof value === "string" ? value : undefined;
}

function formatPrice(priceCents: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
  }).format(priceCents / 100);
}

function dollarsToCents(value: string | undefined): number | undefined {
  if (!value || !/^\d+(\.\d{1,2})?$/.test(value)) return undefined;
  return Math.round(Number(value) * 100);
}

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<PageSearchParams>;
}) {
  const params = await searchParams;
  const category = oneValue(params.category);
  const color = oneValue(params.color);
  const cursor = oneValue(params.cursor);
  const maxPriceDollars = oneValue(params.maxPriceDollars);
  const minPriceDollars = oneValue(params.minPriceDollars);
  const size = oneValue(params.size);
  const requestedSort = oneValue(params.sort);
  const sort = sortOptions.some((option) => option.value === requestedSort)
    ? requestedSort as (typeof sortOptions)[number]["value"]
    : "newest";

  const apiUrl = new URL("/products", process.env.CARTWHEEL_API_URL ?? "http://127.0.0.1:4000");
  apiUrl.searchParams.set("limit", "20");
  apiUrl.searchParams.set("sort", sort);
  if (category) apiUrl.searchParams.set("category", category);
  if (size) apiUrl.searchParams.set("size", size);
  if (color) apiUrl.searchParams.set("color", color);
  const minPriceCents = dollarsToCents(minPriceDollars);
  const maxPriceCents = dollarsToCents(maxPriceDollars);
  if (minPriceCents !== undefined) apiUrl.searchParams.set("minPriceCents", String(minPriceCents));
  if (maxPriceCents !== undefined) apiUrl.searchParams.set("maxPriceCents", String(maxPriceCents));
  if (cursor) apiUrl.searchParams.set("cursor", cursor);

  let products: ProductListResponse | null = null;
  let catalogError: string | null = null;

  try {
    const response = await fetch(apiUrl, { cache: "no-store" });
    if (!response.ok) {
      catalogError = `The catalog API returned status ${response.status}.`;
    } else {
      products = await response.json() as ProductListResponse;
    }
  } catch {
    catalogError = "Could not reach the catalog API. Check that the API server is running.";
  }

  function addCurrentFilters(next: URLSearchParams): void {
    if (size) next.set("size", size);
    if (color) next.set("color", color);
    if (minPriceDollars) next.set("minPriceDollars", minPriceDollars);
    if (maxPriceDollars) next.set("maxPriceDollars", maxPriceDollars);
  }

  function categoryHref(slug?: string): string {
    const next = new URLSearchParams();
    if (slug) next.set("category", slug);
    if (sort !== "newest") next.set("sort", sort);
    addCurrentFilters(next);
    const query = next.toString();
    return query ? `/?${query}` : "/";
  }

  function sortHref(value: string): string {
    const next = new URLSearchParams();
    if (category) next.set("category", category);
    if (value !== "newest") next.set("sort", value);
    addCurrentFilters(next);
    const query = next.toString();
    return query ? `/?${query}` : "/";
  }

  function nextPageHref(nextCursor: string): string {
    const next = new URLSearchParams();
    if (category) next.set("category", category);
    if (sort !== "newest") next.set("sort", sort);
    addCurrentFilters(next);
    next.set("cursor", nextCursor);
    return `/?${next.toString()}`;
  }

  function clearFiltersHref(): string {
    const next = new URLSearchParams();
    if (category) next.set("category", category);
    if (sort !== "newest") next.set("sort", sort);
    const query = next.toString();
    return query ? `/?${query}` : "/";
  }

  return (
    <main>
      <header className="site-header">
        <a className="wordmark" href="/" aria-label="Cartwheel home">cartwheel</a>
        <nav aria-label="Shop categories">
          {categories.map((item) => (
            <a
              aria-current={category === item.slug ? "page" : undefined}
              href={categoryHref(item.slug)}
              key={item.label}
            >
              {item.label}
            </a>
          ))}
        </nav>
        <button className="bag-button" type="button" aria-label="Shopping bag">Bag (0)</button>
      </header>

      <section className="hero">
        <p className="eyebrow">Good things, in motion</p>
        <h1>Make room for<br />your everyday.</h1>
        <p className="intro">Thoughtful finds for the little rituals that make a day yours.</p>
        <a className="shop-button" href="#collection">Explore the collection <span aria-hidden="true">↗</span></a>
      </section>

      <section className="collection" id="collection">
        <div className="collection-heading">
          <div>
            <p className="eyebrow">The first edit</p>
            <h2>Good starts here.</h2>
          </div>
          <nav className="sort-links" aria-label="Sort products">
            {sortOptions.map((option) => (
              <a
                aria-current={sort === option.value ? "true" : undefined}
                href={sortHref(option.value)}
                key={option.value}
              >
                {option.label}
              </a>
            ))}
          </nav>
        </div>

        <form action="/" method="get" className="filter-form">
          {category && <input type="hidden" name="category" value={category} />}
          <input type="hidden" name="sort" value={sort} />
          <label>
            Size
            <select name="size" defaultValue={size ?? ""}>
              <option value="">Any size</option>
              {sizes.map((option) => <option key={option} value={option}>{option}</option>)}
            </select>
          </label>
          <label>
            Color
            <select name="color" defaultValue={color ?? ""}>
              <option value="">Any color</option>
              {colors.map((option) => <option key={option} value={option}>{option}</option>)}
            </select>
          </label>
          <label>
            Minimum price ($)
            <input name="minPriceDollars" type="number" min="0" step="0.01" defaultValue={minPriceDollars ?? ""} />
          </label>
          <label>
            Maximum price ($)
            <input name="maxPriceDollars" type="number" min="0" step="0.01" defaultValue={maxPriceDollars ?? ""} />
          </label>
          <button className="filter-submit" type="submit">Apply filters</button>
          <a className="clear-filters" href={clearFiltersHref()}>Clear</a>
        </form>

        {catalogError ? (
          <p className="catalog-message" role="status">{catalogError}</p>
        ) : products?.items.length ? (
          <>
            <div className="product-grid">
              {products.items.map((product, index) => (
                <article className="product-card" key={product.id}>
                  <a href={`/products/${encodeURIComponent(product.slug)}`}>
                    <div className={`product-art product-art-${index % 4}`}>
                      {product.imageUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={product.imageUrl} alt={product.name} />
                      ) : (
                        <span>{product.brand}</span>
                      )}
                    </div>
                  </a>
                  <p className="product-brand">{product.brand}</p>
                  <h3><a href={`/products/${encodeURIComponent(product.slug)}`}>{product.name}</a></h3>
                  <p className="product-price">{formatPrice(product.priceCents)}</p>
                </article>
              ))}
            </div>
            {products.nextCursor && (
              <div className="pagination">
                <a className="shop-button" href={nextPageHref(products.nextCursor)}>Load more</a>
              </div>
            )}
          </>
        ) : (
          <p className="catalog-message">No products found in this category yet.</p>
        )}
      </section>

      <footer>Cartwheel <span>Made for everyday.</span></footer>
    </main>
  );
}
