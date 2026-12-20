import cataloguePhotos from './cataloguePhotos.json';
// Only replace the shared demo category art. A manager's own photo takes priority.
const photos = import.meta.glob('../assets/products/*.webp', { eager: true, import: 'default' });
const placeholder = /^\/product-images\/(accessories|brakes|chain-sprocket|electrical|engine-oil|suspension|wheel)\.png$/;

export function productImage(product) {
  if (product.image_url && !placeholder.test(product.image_url)) return product.image_url;
  const filename = Object.hasOwn(cataloguePhotos, product.sku) ? cataloguePhotos[product.sku] : product.sku;
  if (filename?.startsWith('/product-images/')) return filename;
  return photos[`../assets/products/${filename}.webp`] || product.image_url;
}
