import { getIndexedProductRecords } from './query-index.js';

const PRODUCT_IMAGE_FIELD = /^image\d*$/i;
const authoredProductImagePromises = new Map();

export function getAuthoredProductImages(root, baseUrl) {
  const productDetails = root.matches?.('.product-details')
    ? root
    : root.querySelector('.product-details');
  if (!productDetails) return [];

  const imageRows = [...productDetails.children]
    .map((row, rowIndex) => {
      const cells = [...row.children];
      const field = cells[0]?.textContent.trim().toLowerCase() || '';
      if (!PRODUCT_IMAGE_FIELD.test(field)) return null;

      const imageUrl = cells[1]?.querySelector('a[href]')?.getAttribute('href')
        || cells[1]?.textContent.trim();
      if (!imageUrl) return null;

      return {
        field,
        imageUrl,
        rowIndex,
      };
    })
    .filter(Boolean)
    .sort((a, b) => {
      const orderA = a.field === 'image' ? 0 : Number(a.field.slice(5));
      const orderB = b.field === 'image' ? 0 : Number(b.field.slice(5));
      return orderA - orderB || a.rowIndex - b.rowIndex;
    });

  const images = [];
  imageRows.forEach(({ imageUrl }) => {
    let url;
    try {
      url = new URL(imageUrl, baseUrl);
    } catch (error) {
      // eslint-disable-next-line no-console
      console.warn('Skipping an invalid authored product image URL.', error);
      return;
    }
    if (!['http:', 'https:'].includes(url.protocol)) {
      // eslint-disable-next-line no-console
      console.warn('Skipping an authored product image URL that is not HTTP or HTTPS.');
      return;
    }
    images.push(url.href);
  });

  return [...new Set(images)];
}

export function fetchAuthoredProductImages(product) {
  const productPath = String(product?.path || '').trim();
  if (!/^\/pages\/products\/[a-z0-9-]+(?:\/[a-z0-9-]+)*$/i.test(productPath)) {
    return Promise.resolve([]);
  }

  const productPageUrl = new URL(productPath, window.location.origin);
  const plainUrl = new URL(`${productPath}.plain.html`, window.location.origin);
  if (!authoredProductImagePromises.has(plainUrl.href)) {
    authoredProductImagePromises.set(plainUrl.href, (async () => {
      const response = await fetch(plainUrl, {
        headers: { Accept: 'text/html' },
      });
      if (!response.ok) {
        throw new Error(`The product page image request failed with status ${response.status}.`);
      }

      const html = await response.text();
      const productDocument = new DOMParser().parseFromString(html, 'text/html');
      return getAuthoredProductImages(productDocument, productPageUrl);
    })());
  }
  return authoredProductImagePromises.get(plainUrl.href);
}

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
  const products = indexedProducts.filter((product) => requestedIds.has(product.id));
  const productsWithImages = await Promise.all(products.map(async (product) => {
    try {
      const images = await fetchAuthoredProductImages(product);
      if (images.length === 0) return product;
      const [image] = images;
      return { ...product, images, image };
    } catch (error) {
      // eslint-disable-next-line no-console
      console.error(`Unable to load authored images for ${product.title}.`, error);
      return product;
    }
  }));
  return new Map(productsWithImages.map((product) => [product.id, product]));
}
