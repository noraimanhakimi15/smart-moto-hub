import { productImage } from '../../../components/productImage.js';
import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Badge, Field, Modal } from '../../../components/ui.jsx';
import { useApi, rm } from '../../../hooks/useApi.js';
import { useCart } from '../../../context/cart.js';

const ICON = { 1: '⛓️', 2: '🛑', 3: '💨', 4: '🛢️', 5: '🛞', 6: '💡', 7: '🧰', 8: '⚙️', 9: '🛞' };
const MODEL_OPTION = /model|bike|motorcycle/i;
const GROUP_LABELS = {
  'sprocket-set-428': 'Sprocket Set 428',
  'front-brake-pad': 'Front Brake Pad',
  'engine-oil-10w40': 'Engine Oil 10W-40',
  'air-filter': 'Air Filter',
  'tyre-17-tubeless': 'Tubeless Tyre · 17 inch',
  'nlk-adjustable-monoshock-lc135': 'NLK Adjustable Monoshock LC135',
};
const PROMO_SLIDES = [
  { eyebrow: 'WORKSHOP PICKS', title: 'Parts for your next service', action: 'Explore top products', target: 'featured' },
  { eyebrow: 'NEW ARRIVALS', title: 'Fresh in the shop', action: 'Browse new arrivals', target: 'new' },
  { eyebrow: 'PROMOTIONS', title: 'Workshop offers', action: 'View promotions', target: 'promo' },
];
const generalAccessories = new Set(['X1-GRIP-PAIR', 'X1-GUARD-HAND', 'X1-LUBE-CHAIN']);
const COLLECTIONS = { featured: 'Top products', new: 'New arrivals', promo: 'Promotions', used: 'Second-hand marketplace', all: 'All products' };

function ProductTile({ group, open }) {
  const { product } = group;
  const photo = productImage(product);
  return <button type="button" className="product-tile shop-product-card" onClick={() => open(group)}>
    {photo
      ? <img loading="lazy" className="product-thumb" src={photo} alt="" />
      : <span className="product-thumb shop-product-placeholder" aria-hidden="true">{ICON[product.category_id] ?? '🏍️'}</span>}
    <strong className="shop-product-name">{product.catalog_source === 'X-One second-hand' && 'Used · '}{group.name}</strong>
    <span className="shop-product-summary"><span className="price">{group.variants.length > 1 && 'From '}{rm(group.price)}</span>
      {product.catalog_source === 'X-One second-hand' && group.stock > 0 ? <small className="used-stock">One available</small> : group.stock === 0 ? <small>Sold out</small> : group.variants.length > 1 && <small>{group.variants.length} options</small>}
    </span>
  </button>;
}

function ProductShelf({ title, groups, open, seeAll, empty }) {
  return <section className="market-section">
    <div className="market-heading"><h2>{title}</h2>
      {groups.length > 0 && <button className="link-btn" onClick={seeAll}>See all <span aria-hidden="true">→</span></button>}
    </div>
    {groups.length ? <div className="market-rail">{groups.slice(0, 6).map(group =>
      <ProductTile key={group.key} group={group} open={open} />)}</div> : <p className="muted">{empty}</p>}
  </section>;
}

const currentPrice = (product) => Number(product.promo_price) > 0 && Number(product.promo_price) < Number(product.selling_price) ? Number(product.promo_price) : Number(product.selling_price);

function modelInName(product, models) {
  const match = product.name.match(/\(([^()]*)\)/);
  const source = match?.[1] ?? product.name;
  return models.find((model) => source.toLowerCase().includes(model.model.toLowerCase()))?.model ?? '';
}

function catalogGroups(products, models) {
  const groups = new Map();
  for (const product of products) {
    const key = product.variant_group ? `variant-${product.variant_group}` : `product-${product.id}`;
    if (!groups.has(key)) groups.set(key, { key, product, variants: [] });
    const group = groups.get(key);
    const modelOptions = Object.entries(product.variant_options ?? {}).find(([name]) => MODEL_OPTION.test(name));
    const optionEntries = Object.entries(product.variant_options ?? {}).filter(([name]) => !MODEL_OPTION.test(name));
    const choices = product.variant_label
      ? [product.variant_label]
      : modelOptions?.[1]?.length ? modelOptions[1] : [modelInName(product, models)].filter(Boolean);
    if (choices.length) {
      for (const label of choices) group.variants.push({ key: `${product.id}-${label}`, product, label, options: Object.fromEntries(optionEntries.map(([name, values]) => [name, values[0]])) });
    } else {
      group.variants.push({ key: `${product.id}-default`, product, label: '', options: Object.fromEntries(optionEntries.map(([name, values]) => [name, values[0]])) });
    }
    if (product.name.length < group.product.name.length) group.product = product;
  }
  return [...groups.values()].map((group) => {
    const unique = new Map();
    for (const variant of group.variants) {
      const label = variant.label.toLowerCase();
      const existing = unique.get(label);
      const isBetter = !existing || (existing.product.catalog_source && !variant.product.catalog_source) || (existing.product.catalog_source === variant.product.catalog_source && variant.product.stock_qty > existing.product.stock_qty);
      if (isBetter) unique.set(label, variant);
    }
    const variants = [...unique.values()];
    const name = GROUP_LABELS[group.key.replace(/^variant-/, '')] ?? group.product.name;
    const productStock = new Map(variants.map((variant) => [variant.product.id, Number(variant.product.stock_qty)]));
    return { ...group, name, variants, price: Math.min(...variants.map((variant) => currentPrice(variant.product))), stock: [...productStock.values()].reduce((sum, stock) => sum + stock, 0) };
  });
}

export default function ShopPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [products, , loadingProducts] = useApi('/products');
  const [categories] = useApi('/categories');
  const [models] = useApi('/motorcycle-models');
  const [compat] = useApi('/product-compatibility');
  const { add, items } = useCart();
  const [model, setModel] = useState('');
  const [cat, setCat] = useState('');
  const [q, setQ] = useState('');
  const [minPrice, setMinPrice] = useState('');
  const [maxPrice, setMaxPrice] = useState('');
  const [sort, setSort] = useState('recommended');
  const [inStockOnly, setInStockOnly] = useState(false);
  const [detailsGroup, setDetailsGroup] = useState(null);
  const [selectedVariantKey, setSelectedVariantKey] = useState('');
  const [selectedOptions, setSelectedOptions] = useState(null);
  const [quantity, setQuantity] = useState(1);
  const [activePromo, setActivePromo] = useState(0);
  const requestedCollection = searchParams.get('browse');
  const collection = Object.hasOwn(COLLECTIONS, requestedCollection) ? requestedCollection : 'all';
  const browsing = Boolean(requestedCollection || model || cat || q || minPrice || maxPrice || inStockOnly || sort !== 'recommended');
  const [page, setPage] = useState(1);
  const pageSize = 36;

  useEffect(() => {
    const timer = window.setInterval(() => setActivePromo((current) => (current + 1) % PROMO_SLIDES.length), 6000);
    return () => window.clearInterval(timer);
  }, []);

  const fitIds = model ? compat.filter((row) => row.motorcycle_model_id === Number(model)).map((row) => row.product_id) : null;
  const filtered = products.filter((product) => product.is_active
    && (!fitIds || fitIds.includes(product.id) || generalAccessories.has(product.sku))
    && (!cat || product.category_id === Number(cat))
    && (!inStockOnly || product.stock_qty > 0)
    && (!minPrice || currentPrice(product) >= Number(minPrice))
    && (!maxPrice || currentPrice(product) <= Number(maxPrice))
    && `${product.name} ${product.sku} ${product.description ?? ''}`.toLowerCase().includes(q.trim().toLowerCase()));
  const shown = filtered.filter((product) => collection === 'used' ? product.catalog_source === 'X-One second-hand' && product.stock_qty > 0
    : collection === 'featured' ? product.is_featured
    : collection === 'new' ? product.is_new_arrival
      : collection === 'promo' ? Number(product.promo_price) > 0 && Number(product.promo_price) < Number(product.selling_price)
        : true);
  const groups = useMemo(() => catalogGroups(shown, models), [shown, models]);
  const requestedProductId = Number(searchParams.get('product') || 0);
  const allGroups = useMemo(() => catalogGroups(products.filter((entry) => entry.is_active), models), [products, models]);
  const linkedGroup = requestedProductId
    ? allGroups.find((entry) => entry.variants.some((variant) => variant.product.id === requestedProductId))
    : null;
  const linkedVariant = linkedGroup?.variants.find((entry) => entry.product.id === requestedProductId);
  const activeDetailsGroup = detailsGroup ?? linkedGroup;
  const sortedGroups = [...groups].sort((a, b) => {
    if (sort === 'price-low') return a.price - b.price;
    if (sort === 'price-high') return b.price - a.price;
    if (sort === 'name') return a.name.localeCompare(b.name);
    if (sort === 'stock') return b.stock - a.stock;
    return 0;
  });
  const totalPages = Math.max(1, Math.ceil(sortedGroups.length / pageSize));
  const changePage = (number) => {
    setPage(number);
    document.getElementById('catalogue-results')?.scrollIntoView({ block: 'start' });
  };
  const visiblePage = Math.min(page, totalPages);
  const selectedVariant = activeDetailsGroup?.variants.find((variant) => variant.key === selectedVariantKey)
    ?? (detailsGroup ? detailsGroup.variants[0] : linkedVariant)
    ?? activeDetailsGroup?.variants[0];
  const optionsForSelection = selectedOptions ?? selectedVariant?.options ?? {};
  const selectedProduct = selectedVariant?.product;
  const m = models.find((entry) => entry.id === Number(model));
  const inCart = (id) => items.filter((item) => item.product.id === id).reduce((sum, item) => sum + item.quantity, 0);
  const remainingStock = (product) => Math.max(0, Math.min(100, Number(product?.stock_qty ?? 0)) - inCart(product?.id));
  const compatibleModels = (productId) => compat.filter((row) => row.product_id === productId).map((row) => models.find((bike) => bike.id === row.motorcycle_model_id)).filter(Boolean);
  const allOptions = selectedProduct?.variant_options ?? {};
  const displayOptions = Object.entries(allOptions).filter(([name]) => !MODEL_OPTION.test(name));

  const openDetails = (group) => {
    const variant = group.variants[0];
    setDetailsGroup(group);
    setSelectedVariantKey(variant.key);
    setSelectedOptions(variant.options);
    setQuantity(1);
  };
  const closeDetails = () => {
    setDetailsGroup(null);
    setSelectedVariantKey('');
    setSelectedOptions(null);
    if (requestedProductId) {
      const next = new URLSearchParams(searchParams);
      next.delete('product');
      setSearchParams(next, { replace: true });
    }
  };
  const chooseVariant = (variant) => {
    setSelectedVariantKey(variant.key);
    setSelectedOptions(variant.options);
    setQuantity(1);
  };
  const addSelected = () => {
    if (!selectedProduct || quantity < 1 || quantity > remainingStock(selectedProduct)) return;
    const modelKey = Object.keys(selectedProduct.variant_options ?? {}).find((key) => MODEL_OPTION.test(key));
    const options = { ...optionsForSelection };
    if (modelKey && selectedVariant?.label) options[modelKey] = selectedVariant.label;
    add(selectedProduct, quantity, options);
    closeDetails();
  };


  const browse = (key = 'all', bike = '', category = '') => {
    setQ(''); setModel(bike); setCat(category); setMinPrice(''); setMaxPrice('');
    setSort('recommended'); setInStockOnly(false); setPage(1);
    setSearchParams(key ? { browse: key } : {});
    window.scrollTo({ top: 0 });
  };
  const shelves = {
    used: allGroups.filter(group => group.product.catalog_source === 'X-One second-hand' && group.stock > 0),
    featured: allGroups.filter(group => group.variants.some(({ product }) => product.is_featured)),
    new: allGroups.filter(group => group.variants.some(({ product }) => product.is_new_arrival)),
    promo: catalogGroups(products.filter(p => p.is_active && currentPrice(p) < Number(p.selling_price)), models),
  };
  const slide = PROMO_SLIDES[activePromo];
  const promo = shelves[slide.target].length ? slide : {
    eyebrow: 'X-ONE MOTORSPORTS', title: 'Find your next upgrade', action: 'Shop all parts', target: 'all',
  };
  const shelf = (key, empty) => <ProductShelf title={COLLECTIONS[key]} groups={shelves[key]}
    open={openDetails} seeAll={() => browse(key)} empty={empty} />;

  return <>
    <div className="shop-search-bar"><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="10" cy="10" r="7" /><path d="m15 15 6 6" /></svg><input type="search" aria-label="Search products" placeholder="Search parts, brands or bikes…" value={q} onChange={(event) => { setQ(event.target.value); setPage(1); }} /></div>
    <div className="toolbar shop-filters" onChange={() => setPage(1)}>
      <select aria-label="Motorcycle model that fits your bike" value={model} onChange={(event) => setModel(event.target.value)}><option value="">All bike models</option>{models.map((entry) => <option key={entry.id} value={entry.id}>{entry.brand} {entry.model} ({entry.year_from}–{entry.year_to ?? 'present'})</option>)}</select>
      <select aria-label="Category" value={cat} onChange={(event) => setCat(event.target.value)}><option value="">All categories</option>{categories.map((entry) => <option key={entry.id} value={entry.id}>{entry.name}</option>)}</select>
      <input aria-label="Minimum price" type="number" min="0" placeholder="Min RM" value={minPrice} onChange={(event) => setMinPrice(event.target.value)} />
      <input aria-label="Maximum price" type="number" min="0" placeholder="Max RM" value={maxPrice} onChange={(event) => setMaxPrice(event.target.value)} />
      <select aria-label="Sort products" value={sort} onChange={(event) => setSort(event.target.value)}><option value="recommended">Recommended</option><option value="price-low">Price: low to high</option><option value="price-high">Price: high to low</option><option value="name">Name: A to Z</option><option value="stock">Availability</option></select>
      <label className="btn btn-ghost"><input type="checkbox" style={{ width: 'auto' }} checked={inStockOnly} onChange={(event) => setInStockOnly(event.target.checked)} /> In stock only</label>
      {(model || cat || q || minPrice || maxPrice || inStockOnly || sort !== 'recommended') && <button type="button" className="link-btn" onClick={() => browse(requestedCollection)}>Clear filters</button>}
      {m && <Badge tone="accent">For {m.brand} {m.model} · includes general accessories</Badge>}
    </div>

    {!browsing && !loadingProducts && <>
    <section className="shop-promo" aria-label="Shop promotions" aria-roledescription="carousel">
      <div className="shop-promo-copy">
        <span className="shop-promo-eyebrow">{promo.eyebrow}</span>
        <h1>{promo.title}</h1>
        <button type="button" className="btn shop-promo-cta" onClick={() => browse(promo.target)}>{promo.action} →</button>
      </div>
      <img className="storefront-art" src="/product-images/x-one-storefront.webp" alt="Illustration of the X-One Motorsports workshop in Melaka" fetchPriority="high" />
      <div className="shop-promo-controls">
        <button type="button" aria-label="Previous promotion" onClick={() => setActivePromo((activePromo + PROMO_SLIDES.length - 1) % PROMO_SLIDES.length)}>‹</button>
        <div className="shop-promo-dots">{PROMO_SLIDES.map((slide, index) => <button type="button" key={slide.eyebrow} className={index === activePromo ? 'active' : ''} aria-label={`Show slide ${index + 1}: ${shelves[slide.target].length ? slide.eyebrow : "All parts"}`} aria-current={index === activePromo ? 'true' : undefined} onClick={() => setActivePromo(index)} />)}</div>
        <button type="button" aria-label="Next promotion" onClick={() => setActivePromo((activePromo + 1) % PROMO_SLIDES.length)}>›</button>
      </div>
    </section>
      <section className="market-section bike-directory">
        <div className="market-heading"><h2>Shop by bike</h2></div>
        <div className="market-directory">{models.map(bike => <button key={bike.id}
          onClick={() => browse('all', String(bike.id))}><small>{bike.brand}</small><strong>{bike.model}</strong></button>)}</div>
      </section>
      {shelf('featured', 'Shop picks will appear here.')}
      <section className="market-section">
        <div className="market-heading"><h2>Shop by category</h2></div>
        <div className="category-directory">{categories.map(category => <button key={category.id}
          onClick={() => browse('all', '', String(category.id))}>{category.name} <span aria-hidden="true">↗</span></button>)}</div>
      </section>
      {shelves.used.length > 0 && shelf('used', 'Check back for inspected trade-ins.')}
      {shelf('new', 'New arrivals will appear here.')}
      {shelves.promo.length > 0 && shelf('promo', 'There are no active promotions today.')}
    </>}
    <section className="market-section" id="catalogue-results">
    <div className="market-heading"><h2>{COLLECTIONS[collection]}</h2>
      {browsing ? <button className="link-btn" onClick={() => browse(null)}>Back to shop home</button>
        : <button className="link-btn" onClick={() => browse('all')}>See all <span aria-hidden="true">→</span></button>}</div>
    {collection === 'used' && <div className="resale-intro">
      <div><strong>Give a part a second ride</strong>
        <p>Each listing is a single workshop trade-in. Read the condition notes and check the fit before buying.</p></div>
      <div><strong>Replacing a part?</strong><p>After checkout, open My Orders and choose Book inspection to request a trade-in for points.</p></div>
    </div>}
    <div className="product-grid product-grid-shop">
      {sortedGroups.slice((visiblePage - 1) * pageSize, visiblePage * pageSize).map(group =>
        <ProductTile key={group.key} group={group} open={openDetails} />)}
      {!sortedGroups.length && <p className="muted">{loadingProducts ? 'Loading parts…' : 'No products match this selection.'}</p>}
    </div>
    {sortedGroups.length > pageSize && <nav className="shop-pagination" aria-label="Product pages"><button type="button" className="btn btn-ghost" disabled={visiblePage === 1} onClick={() => changePage(visiblePage - 1)}>Previous</button><span>Page {visiblePage} of {totalPages} · {sortedGroups.length} listings</span><button type="button" className="btn btn-ghost" disabled={visiblePage >= totalPages} onClick={() => changePage(visiblePage + 1)}>Next</button></nav>}

    </section>

    <Modal open={!!activeDetailsGroup} title={activeDetailsGroup?.name} onClose={closeDetails} footer={<><button className="btn btn-ghost" onClick={closeDetails}>Close</button><button className="btn" disabled={!selectedProduct || remainingStock(selectedProduct) === 0 || quantity < 1 || quantity > remainingStock(selectedProduct)} onClick={addSelected}>Add to cart · {selectedProduct && rm(currentPrice(selectedProduct) * quantity)}</button></>}>
      {activeDetailsGroup && selectedProduct && <div className="product-detail">
        {productImage(selectedProduct) ? <img src={productImage(selectedProduct)} alt={selectedProduct.name} className="product-detail-image" /> : <div className="product-detail-placeholder">{ICON[selectedProduct.category_id] ?? '🏍️'}</div>}
        <div className="product-detail-price">{rm(currentPrice(selectedProduct))}{currentPrice(selectedProduct) < Number(selectedProduct.selling_price) && <small className="product-old-price">{rm(selectedProduct.selling_price)}</small>}</div>
        <div className="product-detail-meta"><span>SKU: {selectedProduct.sku}</span><span>{categories.find((entry) => entry.id === selectedProduct.category_id)?.name ?? 'Motorcycle parts'}</span><span>{selectedProduct.stock_qty > 0 ? `${remainingStock(selectedProduct)} available` : 'Out of stock'}</span></div>
        {activeDetailsGroup.variants.some((variant) => variant.label) && <Field label="Model / variation"><div className="product-variation-list">{activeDetailsGroup.variants.filter((variant) => variant.label).map((variant) => <button type="button" key={variant.key} className={`product-variation ${variant.key === selectedVariantKey ? 'active' : ''}`} onClick={() => chooseVariant(variant)}><span>{variant.label}</span><small className="variation-meta">{rm(currentPrice(variant.product))} · {variant.product.stock_qty} in stock</small></button>)}</div></Field>}
        {displayOptions.map(([name, values]) => <Field key={`${selectedProduct.id}-${name}`} label={name}><div className="product-variation-list">{values.map((value) => <button type="button" className={`product-variation ${optionsForSelection[name] === value ? 'active' : ''}`} key={value} onClick={() => setSelectedOptions((current) => ({ ...(current ?? selectedVariant?.options ?? {}), [name]: value }))}>{value}</button>)}</div></Field>)}
        <Field label={`Quantity${selectedProduct.stock_qty ? ` (up to ${remainingStock(selectedProduct)})` : ''}`}><input aria-label="Product quantity" type="number" min="1" max={remainingStock(selectedProduct)} value={quantity} disabled={remainingStock(selectedProduct) === 0} onChange={(event) => setQuantity(Math.max(1, Math.min(100, remainingStock(selectedProduct), Math.floor(Number(event.target.value)) || 1)))} /></Field>
        <section><h3>{selectedProduct.catalog_source === 'X-One second-hand' ? 'Condition & inspection' : 'Product description'}</h3><p className="product-detail-description">{selectedProduct.description || 'Product information will be added soon.'}</p></section>
        <section><h3>Fitment and details</h3><p className="product-detail-description">{generalAccessories.has(selectedProduct.sku) ? 'Universal application · check the requirements above before ordering.' : compatibleModels(selectedProduct.id).map((bike) => `${bike.brand} ${bike.model}${bike.year_from ? ` (${bike.year_from}–${bike.year_to ?? 'present'})` : ''}`).join(', ') || 'Ask staff to confirm compatibility.'}</p><p className="product-detail-description">Illustrative photos · Training catalogue. Confirm fitment with the workshop before purchase.</p></section>
        <section><h3>Delivery and returns</h3><p className="product-detail-description">Courier delivery is RM 10 in this demo. After delivery, eligible online orders can request a return within 7 days. Refunds are simulated and are not sent to a bank.</p></section>
        <small className="muted">Product code: {selectedProduct.sku}</small>
      </div>}
    </Modal>
  </>;
}
