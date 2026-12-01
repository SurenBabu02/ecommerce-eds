let queryIndexPromise;
let indexedPathsPromise;
const productIndexPromises = new Map();

function hasValue(value) {
  return value !== undefined && value !== null && String(value).trim() !== '';
}

async function fetchIndexRows(indexUrl, indexName) {
  const rows = [];
  let offset = 0;
  let total;

  do {
    const url = new URL(indexUrl, window.location.origin);
    url.searchParams.set('offset', String(offset));
    // eslint-disable-next-line no-await-in-loop
    const response = await fetch(url, {
      headers: { Accept: 'application/json' },
    });
    if (!response.ok) {
      throw new Error(`The ${indexName} request failed with status ${response.status}.`);
    }

    // eslint-disable-next-line no-await-in-loop
    const page = await response.json();
    const pageTotal = Number(page?.total);
    const limit = Number(page?.limit);
    if (!page || typeof page !== 'object' || Array.isArray(page)
      || !Array.isArray(page.data)
      || !Number.isSafeInteger(pageTotal)
      || pageTotal < 0
      || !Number.isSafeInteger(limit)
      || limit < 1
      || Number(page.offset) !== offset
      || page.data.length > limit
      || (total !== undefined && pageTotal !== total)) {
      throw new Error(`The ${indexName} returned an invalid page.`);
    }

    total = pageTotal;
    if (page.data.length === 0 && rows.length < total) {
      throw new Error(`The ${indexName} returned no rows before its reported total.`);
    }
    rows.push(...page.data);
    offset += page.data.length;
  } while (offset < total);

  if (rows.length !== total) {
    throw new Error(`The ${indexName} row count does not match its reported total.`);
  }

  return rows;
}

function fetchQueryIndexRows() {
  if (!queryIndexPromise) {
    queryIndexPromise = fetchIndexRows('/query-index.json', 'query index');
  }
  return queryIndexPromise;
}

function getIndexedPaths() {
  if (!indexedPathsPromise) {
    indexedPathsPromise = fetchQueryIndexRows()
      .then((rows) => new Set(rows.map((entry) => entry?.path)
        .filter((path) => typeof path === 'string')))
      .catch((error) => {
        // eslint-disable-next-line no-console
        console.error('Unable to load page paths from query index.', error);
        return null;
      });
  }

  return indexedPathsPromise;
}

export default function getIndexedCategoryPaths() {
  return getIndexedPaths().then((paths) => (
    paths && new Set([...paths].filter((path) => /^\/pages\/categories\/[a-z0-9-]+$/.test(path)))
  ));
}

export function getIndexedProductPaths() {
  return getIndexedPaths().then((paths) => (
    paths && new Set([...paths].filter((path) => (
      /^\/pages\/products\/[a-z0-9-]+(?:\/[a-z0-9-]+)*$/.test(path)
    )))
  ));
}

function normalizeProductRecords(rows, indexName) {
  const records = [];
  rows.forEach((entry) => {
    const path = String(entry?.path || '');
    if (!/^\/pages\/products\//.test(path)) return;

    const hasProductFields = [
      entry.id,
      entry['category-slug'],
      entry.categorySlug,
      entry['product-slug'],
      entry.productSlug,
      entry.brand,
      entry.category,
      entry.price,
    ].some(hasValue);
    if (!hasProductFields) return;

    const productSlug = String(
      entry['product-slug'] || entry.productSlug || path.split('/').filter(Boolean).pop() || '',
    ).trim().toLowerCase();
    const categorySlug = String(entry['category-slug'] || entry.categorySlug || '')
      .trim()
      .toLowerCase();
    const id = String(entry.id || '').trim();
    const brand = String(entry.brand || '').trim();
    const category = String(entry.category || '').trim();
    const price = Number(String(entry.price || '').replace(/,/g, ''));
    const featured = Number(entry.featured);
    const imageFields = Object.entries(entry)
      .filter(([field, value]) => /^image\d*$/i.test(field) && hasValue(value))
      .sort(([fieldA], [fieldB]) => {
        const orderA = Number(fieldA.match(/\d+$/)?.[0] || 1);
        const orderB = Number(fieldB.match(/\d+$/)?.[0] || 1);
        return orderA - orderB;
      });
    const images = [...new Set(imageFields.map(([, value]) => String(value).trim()))];
    const indexedTitle = String(entry['product-title'] || entry.productTitle || entry.title || '')
      .trim();
    const title = indexedTitle.split(/\s+[–—]\s+/)[0].trim();
    const description = String(
      entry['product-description'] || entry.productDescription || entry.description || '',
    ).trim();
    const missing = [];
    if (!id) missing.push('id');
    if (!productSlug) missing.push('product-slug');
    if (!categorySlug) missing.push('category-slug');
    if (!title) missing.push('title');
    if (!brand) missing.push('brand');
    if (!category) missing.push('category');
    if (!Number.isFinite(price) || price < 0) missing.push('price');
    if (!Number.isFinite(featured)) missing.push('featured');
    if (images.length === 0) missing.push('image');
    if (missing.length > 0) {
      // eslint-disable-next-line no-console
      console.warn(`Skipping incomplete product "${path}" from ${indexName}: missing ${missing.join(', ')}.`);
      return;
    }

    records.push({
      ...entry,
      id,
      path,
      productSlug,
      categorySlug,
      title,
      name: title,
      description,
      brand,
      category,
      price,
      featured,
      images,
      image: images[0],
    });
  });

  return records;
}

export function getIndexedProductRecords() {
  return fetchQueryIndexRows().then((rows) => normalizeProductRecords(rows, 'query-index.json'));
}

export function getProductRecordsFromIndex(indexUrl) {
  const url = new URL(indexUrl, window.location.origin);
  const key = url.href;
  if (!productIndexPromises.has(key)) {
    productIndexPromises.set(
      key,
      fetchIndexRows(url, 'product index').then((rows) => normalizeProductRecords(rows, url.href)),
    );
  }
  return productIndexPromises.get(key);
}
