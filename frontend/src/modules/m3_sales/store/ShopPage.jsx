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
  { eyebrow: 'RIDER-READY COMBOS', title: 'Build your next setup.', description: 'Give your sprocket, chain and service bundles a bold campaign graphic.', action: 'Explore combo kits', query: 'sprocket', image: '' },
  { eyebrow: 'JUST DROPPED', title: 'Fresh parts. Fresh ride.', description: 'Showcase new arrivals with your own product photography or launch artwork.', action: 'See new arrivals', query: '', image: '' },
  { eyebrow: 'SHOP PROMOTION', title: 'Make your next upgrade count.', description: 'Feature a limited-time offer, workshop deal or seasonal promotion here.', action: 'Browse the shop', query: '', image: '' },
];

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
    return { ...group, name, variants, price: Math.min(...variants.map((variant) => Number(variant.product.selling_price))), stock: [...productStock.values()].reduce((sum, stock) => sum + stock, 0) };
  });
}

export default function ShopPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [products] = useApi('/products');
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

  useEffect(() => {
    const timer = window.setInterval(() => setActivePromo((current) => (current + 1) % PROMO_SLIDES.length), 6000);
    return () => window.clearInterval(timer);
  }, []);

  const fitIds = model ? compat.filter((row) => row.motorcycle_model_id === Number(model)).map((row) => row.product_id) : null;
  const shown = products.filter((product) => product.is_active
    && (!fitIds || fitIds.includes(product.id))
    && (!cat || product.category_id === Number(cat))
    && (!inStockOnly || product.stock_qty > 0)
    && (!minPrice || Number(product.selling_price) >= Number(minPrice))
    && (!maxPrice || Number(product.selling_price) <= Number(maxPrice))
    && `${product.name} ${product.sku} ${product.description ?? ''}`.toLowerCase().includes(q.trim().toLowerCase()));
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
  const selectedVariant = activeDetailsGroup?.variants.find((variant) => variant.key === selectedVariantKey)
    ?? (detailsGroup ? detailsGroup.variants[0] : linkedVariant)
    ?? activeDetailsGroup?.variants[0];
  const optionsForSelection = selectedOptions ?? selectedVariant?.options ?? {};
  const selectedProduct = selectedVariant?.product;
  const m = models.find((entry) => entry.id === Number(model));
  const inCart = (id) => items.filter((item) => item.product.id === id).reduce((sum, item) => sum + item.quantity, 0);
  const remainingStock = (product) => Math.max(0, Number(product?.stock_qty ?? 0) - inCart(product?.id));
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

  const promo = PROMO_SLIDES[activePromo];

  return <>
    <section className="shop-promo" aria-label="Shop promotions" aria-roledescription="carousel">
      <div className="shop-promo-copy">
        <span className="shop-promo-eyebrow">{promo.eyebrow}</span>
        <h1>{promo.title}</h1>
        <p>{promo.description}</p>
        <button type="button" className="btn shop-promo-cta" onClick={() => { setQ(promo.query); document.querySelector('.shop-search-bar input')?.focus(); }}>{promo.action}<span aria-hidden="true"> →</span></button>
      </div>
      <div className="shop-promo-art" aria-label={promo.image ? undefined : 'Banner artwork placeholder'}>
        {promo.image ? <img src={promo.image} alt={`${promo.eyebrow} banner`} /> : <div className="shop-promo-art-placeholder"><span aria-hidden="true">＋</span><strong>Add banner artwork</strong><small>Place the image in frontend/public/banners and set its path in PROMO_SLIDES</small></div>}
      </div>
      <div className="shop-promo-controls">
        <button type="button" aria-label="Previous promotion" onClick={() => setActivePromo((activePromo + PROMO_SLIDES.length - 1) % PROMO_SLIDES.length)}>‹</button>
        <div className="shop-promo-dots">{PROMO_SLIDES.map((slide, index) => <button type="button" key={slide.eyebrow} className={index === activePromo ? 'active' : ''} aria-label={`Show promotion ${index + 1}: ${slide.eyebrow}`} aria-current={index === activePromo ? 'true' : undefined} onClick={() => setActivePromo(index)} />)}</div>
        <button type="button" aria-label="Next promotion" onClick={() => setActivePromo((activePromo + 1) % PROMO_SLIDES.length)}>›</button>
      </div>
    </section>
    <div className="shop-search-bar"><input aria-label="Search products" placeholder="Search motorcycle parts, brands, models…" value={q} onChange={(event) => setQ(event.target.value)} /></div>
    <div className="toolbar shop-filters">
      <select aria-label="Motorcycle model that fits your bike" value={model} onChange={(event) => setModel(event.target.value)}><option value="">Parts that fit your bike · all models</option>{models.map((entry) => <option key={entry.id} value={entry.id}>{entry.brand} {entry.model} ({entry.year_from}–{entry.year_to ?? 'present'})</option>)}</select>
      <select aria-label="Category" value={cat} onChange={(event) => setCat(event.target.value)}><option value="">All categories</option>{categories.map((entry) => <option key={entry.id} value={entry.id}>{entry.name}</option>)}</select>
      <input aria-label="Minimum price" type="number" min="0" placeholder="Min RM" value={minPrice} onChange={(event) => setMinPrice(event.target.value)} />
      <input aria-label="Maximum price" type="number" min="0" placeholder="Max RM" value={maxPrice} onChange={(event) => setMaxPrice(event.target.value)} />
      <select aria-label="Sort products" value={sort} onChange={(event) => setSort(event.target.value)}><option value="recommended">Recommended</option><option value="price-low">Price: low to high</option><option value="price-high">Price: high to low</option><option value="name">Name: A to Z</option><option value="stock">Availability</option></select>
      <label className="btn btn-ghost"><input type="checkbox" style={{ width: 'auto' }} checked={inStockOnly} onChange={(event) => setInStockOnly(event.target.checked)} /> In stock only</label>
      {m && <Badge tone="accent">Showing parts for {m.brand} {m.model}</Badge>}
    </div>

    <div className="product-grid product-grid-shop">
      {sortedGroups.map((group) => {
        const product = group.product;
        return <article key={group.key} className="product-tile shop-product-card" role="button" tabIndex={0} aria-label={`View ${group.name} details`} onClick={() => openDetails(group)} onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); openDetails(group); } }}>
          {product.image_url ? <img className="product-thumb" src={product.image_url} alt="" /> : <div className="product-thumb shop-product-placeholder">{ICON[product.category_id] ?? '🏍️'}</div>}
          <strong className="shop-product-name">{group.name}</strong>
          <div className="shop-product-summary"><span className="price">{group.variants.length > 1 ? `From ${rm(group.price)}` : rm(group.price)}</span><span className={group.stock > 0 ? 'badge badge-green' : 'badge badge-red'}>{group.stock > 0 ? `${group.stock} in stock` : 'Out of stock'}</span></div>
          {group.variants.length > 1 && <small className="muted">{group.variants.length} variations · Click to choose</small>}
        </article>;
      })}
      {!sortedGroups.length && <p className="muted">No parts match. Try a broader search.</p>}
    </div>

    <Modal open={!!activeDetailsGroup} title={activeDetailsGroup?.name} onClose={closeDetails} footer={<><button className="btn btn-ghost" onClick={closeDetails}>Close</button><button className="btn" disabled={!selectedProduct || remainingStock(selectedProduct) === 0 || quantity < 1 || quantity > remainingStock(selectedProduct)} onClick={addSelected}>Add to cart · {selectedProduct && rm(Number(selectedProduct.selling_price) * quantity)}</button></>}>
      {activeDetailsGroup && selectedProduct && <div className="product-detail">
        {selectedProduct.image_url ? <img src={selectedProduct.image_url} alt={selectedProduct.name} className="product-detail-image" /> : <div className="product-detail-placeholder">{ICON[selectedProduct.category_id] ?? '🏍️'}</div>}
        <div className="product-detail-price">{rm(selectedProduct.selling_price)}</div>
        <div className="product-detail-meta"><span>SKU: {selectedProduct.sku}</span><span>{categories.find((entry) => entry.id === selectedProduct.category_id)?.name ?? 'Motorcycle parts'}</span><span>{selectedProduct.stock_qty > 0 ? `${remainingStock(selectedProduct)} available` : 'Out of stock'}</span></div>
        {activeDetailsGroup.variants.some((variant) => variant.label) && <Field label="Model / variation"><div className="product-variation-list">{activeDetailsGroup.variants.filter((variant) => variant.label).map((variant) => <button type="button" key={variant.key} className={`product-variation ${variant.key === selectedVariantKey ? 'active' : ''}`} onClick={() => chooseVariant(variant)}><span>{variant.label}</span><small className="variation-meta">{rm(variant.product.selling_price)} · {variant.product.stock_qty} in stock</small></button>)}</div></Field>}
        {displayOptions.map(([name, values]) => <Field key={`${selectedProduct.id}-${name}`} label={name}><div className="product-variation-list">{values.map((value) => <button type="button" className={`product-variation ${optionsForSelection[name] === value ? 'active' : ''}`} key={value} onClick={() => setSelectedOptions((current) => ({ ...(current ?? selectedVariant?.options ?? {}), [name]: value }))}>{value}</button>)}</div></Field>)}
        <Field label={`Quantity${selectedProduct.stock_qty ? ` (up to ${remainingStock(selectedProduct)})` : ''}`}><input aria-label="Product quantity" type="number" min="1" max={remainingStock(selectedProduct)} value={quantity} disabled={remainingStock(selectedProduct) === 0} onChange={(event) => setQuantity(Math.max(1, Math.min(remainingStock(selectedProduct), Number(event.target.value) || 1)))} /></Field>
        <section><h3>Product description</h3><p className="product-detail-description">{selectedProduct.description || 'Product information will be added soon.'}</p></section>
        <section><h3>Fitment and details</h3><p className="product-detail-description">Fits: {compatibleModels(selectedProduct.id).map((bike) => `${bike.brand} ${bike.model}${bike.year_from ? ` (${bike.year_from}–${bike.year_to ?? 'present'})` : ''}`).join(', ') || selectedVariant?.label || 'Ask staff to confirm compatibility.'}</p><p className="product-detail-description">Stock and fitment shown are demo records. Confirm model year and fitment with shop staff before purchase.</p></section>
        <section><h3>Delivery and returns</h3><p className="product-detail-description">Courier delivery is RM 10 in this demo. After delivery, eligible online orders can request a return within 7 days. Refunds are simulated and are not sent to a bank.</p></section>
        <small className="muted">Product code: {selectedProduct.sku}{selectedProduct.catalog_source ? ` · Demo source: ${selectedProduct.catalog_source}` : ''}</small>
      </div>}
    </Modal>
  </>;
}
