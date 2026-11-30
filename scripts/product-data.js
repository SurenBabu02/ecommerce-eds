import { getIndexedProductRecords } from './query-index.js';

export function getProductSlug(product) {
  const rawSlug = String(
    product?.productSlug
      || product?.productslug
      || product?.title
      || product?.name
      || '',
  ).trim().toLowerCase();
  const slug = rawSlug.replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  return /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) ? slug : '';
}

export function getProductDetailsPath(product, indexedProductPaths) {
  const productSlug = getProductSlug(product);
  const categorySlug = String(product?.categorySlug || '').trim().toLowerCase();
  if (categorySlug && productSlug) {
    return `/pages/products/${categorySlug}/${productSlug}`;
  }

  const indexedProductPath = String(product?.path || '').trim();
  if (indexedProductPath && indexedProductPaths?.has(indexedProductPath)) {
    return indexedProductPath;
  }

  const legacyProductPath = productSlug ? `/pages/products/${productSlug}` : '';
  if (legacyProductPath && indexedProductPaths?.has(legacyProductPath)) {
    return legacyProductPath;
  }

  const productId = String(product?.id || '').trim();
  if (!productId) throw new Error('Cannot create a product detail URL without a product ID.');
  const url = new URL('/pages/product-details', window.location.origin);
  url.searchParams.set('productId', productId);
  if (categorySlug) url.searchParams.set('categorySlug', categorySlug);
  return `${url.pathname}${url.search}`;
}

export default async function fetchProductsByIds(productIds) {
  const requestedIds = new Set(productIds.map((id) => String(id).trim()).filter(Boolean));
  if (requestedIds.size === 0) return new Map();

  const indexedProducts = await getIndexedProductRecords();
  return new Map(indexedProducts
    .filter((product) => requestedIds.has(product.id))
    .map((product) => [product.id, product]));
}
