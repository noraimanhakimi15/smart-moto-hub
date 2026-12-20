// Only replace the shared demo category art. A manager's own photo takes priority.
const photos = import.meta.glob('../assets/products/*.webp', { eager: true, import: 'default' });
const placeholder = /^\/product-images\/(accessories|brakes|chain-sprocket|electrical|engine-oil|suspension|wheel)\.png$/;

export function productImage(product) {
  if (product.image_url && !placeholder.test(product.image_url)) return product.image_url;
  return photos[`../assets/products/${product.sku}.webp`] || product.image_url;
}
