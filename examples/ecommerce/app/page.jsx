import { catalogSearchInput, MAX_QUERY_LENGTH, searchProducts } from "../lib/catalog.mjs";

export default async function CatalogPage({ searchParams }) {
  const { q } = await searchParams;
  const search = catalogSearchInput.safeParse({ q });
  const results = search.success ? searchProducts(search.data.q) : [];

  return (
    <main>
      <h1>Demo Shop Catalog</h1>
      <form role="search" action="/">
        <label htmlFor="query">Search by product name or tag</label>
        <div className="search">
          <input
            id="query"
            name="q"
            type="search"
            defaultValue={typeof q === "string" ? q.slice(0, MAX_QUERY_LENGTH) : ""}
            maxLength={MAX_QUERY_LENGTH}
            required
          />
          <button type="submit">Search</button>
        </div>
      </form>
      {q !== undefined && !search.success && <p>Enter a search term of 1–{MAX_QUERY_LENGTH} characters.</p>}
      {search.success && (
        results.length ? (
          <table>
            <caption>Products matching “{search.data.q}”</caption>
            <thead>
              <tr>
                <th scope="col">Product</th>
                <th scope="col">ID</th>
                <th scope="col">Price (USD)</th>
              </tr>
            </thead>
            <tbody>
              {results.map(({ id, name, price }) => (
                <tr key={id}>
                  <th scope="row">{name}</th>
                  <td>{id}</td>
                  <td>{price.toFixed(2)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : <p>No products match “{search.data.q}”.</p>
      )}
    </main>
  );
}
