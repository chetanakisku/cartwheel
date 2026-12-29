const categories = ["New arrivals", "Clothing", "Home", "Accessories"];

export default function HomePage() {
  return (
    <main>
      <header className="site-header">
        <a className="wordmark" href="/" aria-label="Cartwheel home">cartwheel</a>
        <nav aria-label="Shop categories">
          {categories.map((category) => <a href="#collection" key={category}>{category}</a>)}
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
        <div>
          <p className="eyebrow">The first edit</p>
          <h2>Good starts here.</h2>
        </div>
        <p className="collection-note">The storefront is taking shape. Products will appear here once the catalog API is ready.</p>
      </section>
      <footer>Cartwheel <span>Made for everyday.</span></footer>
    </main>
  );
}
