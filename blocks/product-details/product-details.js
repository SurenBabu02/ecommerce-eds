import { addToCart as addProductToCart } from '../../scripts/cart.js';
import { getWishlist, toggleWishlist } from '../../scripts/account.js';
import { createBreadcrumb, updatePageBreadcrumb } from '../../scripts/breadcrumb.js';
import {
  fetchAuthoredProductImages,
  getAuthoredProductImages,
  getProductDetailsPath,
  getProductSlug,
} from '../../scripts/product-data.js';
import { getIndexedProductPaths, getIndexedProductRecords } from '../../scripts/query-index.js';

const PRODUCT_PLACEHOLDER = '/blocks/product-listing/images/product-placeholder.svg';
const AUTHORED_PRODUCT_FIELDS = {
  name: 'title',
  subtitle: 'description',
  price: 'price',
  'discounted-price': 'discountedPrice',
  currency: 'currency',
  'discount-percent': 'discountPercent',
  warranty: 'warranty',
  'in-the-box': 'inTheBox',
  features: 'features',
};
const FOOTWEAR_SIZES = ['3', '4', '5', '6', '7', '8', '9', '10', '11'];
const CLOTHING_SIZES = ['XS', 'S', 'M', 'L', 'XL'];
let sizeSelectorId = 0;

function createElement(tagName, className, text) {
  const element = document.createElement(tagName);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

function createWishlistIcon() {
  const icon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  icon.setAttribute('viewBox', '0 0 24 24');
  icon.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  path.setAttribute(
    'd',
    'M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 '
      + '5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 '
      + '5.5 0 0 0 0-7.78z',
  );
  icon.append(path);
  return icon;
}

function setProductImage(image, imageUrl, alt) {
  const placeholderUrl = new URL(PRODUCT_PLACEHOLDER, window.location.origin).href;
  image.alt = alt;
  image.addEventListener('error', () => {
    if (image.src !== placeholderUrl) image.src = placeholderUrl;
  }, { once: true });
  image.src = imageUrl;
}

function formatPrice(price, currency = 'USD') {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency,
    maximumFractionDigits: 0,
  }).format(Number(price));
}

function getAuthoredProductDetails(block) {
  const details = {};
  [...block.children].forEach((row) => {
    const cells = [...row.children];
    const field = cells[0]?.textContent.trim().toLowerCase();
    const property = AUTHORED_PRODUCT_FIELDS[field];
    if (!property || !cells[1] || field === 'field' || field === 'value') return;

    if (property === 'features') {
      const features = [...cells[1].querySelectorAll('li')]
        .map((item) => item.textContent.trim())
        .filter(Boolean);
      if (features.length) details.features = features;
      return;
    }

    const value = cells[1].textContent.trim();
    if (!value) return;

    if (property === 'price' || property === 'discountedPrice') {
      const price = Number(value.replace(/,/g, ''));
      if (!Number.isFinite(price) || price < 0) {
        // eslint-disable-next-line no-console
        console.warn(`Ignoring invalid authored product ${field}.`);
        return;
      }
      details[property] = price;
      return;
    }

    if (property === 'discountPercent') {
      const discountPercent = Number(value.replace(/%$/, ''));
      if (!Number.isFinite(discountPercent) || discountPercent < 0 || discountPercent > 100) {
        // eslint-disable-next-line no-console
        console.warn('Ignoring invalid authored product discount-percent.');
        return;
      }
      details[property] = discountPercent;
      return;
    }

    if (property === 'currency') {
      try {
        details.currency = new Intl.NumberFormat(
          'en-US',
          { style: 'currency', currency: value },
        ).resolvedOptions().currency;
      } catch (error) {
        // eslint-disable-next-line no-console
        console.warn('Ignoring invalid authored product currency.', error);
      }
      return;
    }
    details[property] = value;
  });
  return details;
}

function getProductSizeOptions(product) {
  const category = String(product.category || '').trim().toLowerCase();
  const categorySlug = String(product.categorySlug || '').trim().toLowerCase();
  if (categorySlug === 'footwear' || /\b(shoes?|sneakers?|trainers?)\b/.test(category)) {
    return FOOTWEAR_SIZES;
  }
  if (categorySlug === 'fashion' && /\b(clothing|apparel)\b/.test(category)) {
    return CLOTHING_SIZES;
  }
  return null;
}

function createSizeSelector(product, sizes, onSelect) {
  sizeSelectorId += 1;
  const fieldset = createElement('fieldset', 'pdp-size-selector');
  const legend = createElement('legend', '', 'SELECT SIZE');
  const chartButton = createElement('button', 'pdp-size-chart-button', 'SIZE CHART ›');
  chartButton.type = 'button';
  chartButton.setAttribute('aria-haspopup', 'dialog');
  legend.append(chartButton);
  fieldset.append(legend);

  const options = createElement('div', 'pdp-size-options');
  sizes.forEach((size, index) => {
    const optionId = `pdp-size-${sizeSelectorId}-${index}`;
    const label = createElement('label', 'pdp-size-option');
    const input = document.createElement('input');
    input.type = 'radio';
    input.name = `pdp-size-${sizeSelectorId}`;
    input.id = optionId;
    input.value = size;
    const value = createElement('span', '', size);
    label.htmlFor = optionId;
    label.append(input, value);
    input.addEventListener('change', () => onSelect(size));
    options.append(label);
  });
  fieldset.append(options);

  const dialog = document.createElement('dialog');
  dialog.className = 'pdp-size-chart';
  dialog.setAttribute('aria-labelledby', `pdp-size-chart-title-${sizeSelectorId}`);
  const chartHeading = createElement('h2', '', 'Available Sizes');
  chartHeading.id = `pdp-size-chart-title-${sizeSelectorId}`;
  const chartDescription = createElement(
    'p',
    '',
    `Available sizes for ${String(product.category || 'this product').toLowerCase()}.`,
  );
  const sizeList = createElement('ul', 'pdp-size-chart-list');
  sizes.forEach((size) => sizeList.append(createElement('li', '', size)));
  const closeButton = createElement('button', 'pdp-size-chart-close', 'Close');
  closeButton.type = 'button';
  closeButton.addEventListener('click', () => dialog.close());
  dialog.append(chartHeading, chartDescription, sizeList, closeButton);
  chartButton.addEventListener('click', () => dialog.showModal());

  return { fieldset, dialog };
}

function createRelatedSizeDialog(product, sizes, onConfirm) {
  sizeSelectorId += 1;
  const dialog = document.createElement('dialog');
  dialog.className = 'related-size-dialog';
  const heading = createElement('h2', '', `Choose a size for ${product.title}`);
  heading.id = `related-size-title-${sizeSelectorId}`;
  dialog.setAttribute('aria-labelledby', heading.id);

  const fieldset = createElement('fieldset', 'related-size-options');
  fieldset.append(createElement('legend', '', 'Select a size'));
  const options = createElement('div', 'pdp-size-options');
  const addButton = createElement('button', 'related-size-add', 'Add to Cart');
  addButton.type = 'button';
  addButton.disabled = true;

  sizes.forEach((size, index) => {
    const optionId = `related-size-${sizeSelectorId}-${index}`;
    const label = createElement('label', 'pdp-size-option');
    const input = document.createElement('input');
    input.type = 'radio';
    input.name = `related-size-${sizeSelectorId}`;
    input.id = optionId;
    input.value = size;
    input.addEventListener('change', () => {
      addButton.disabled = false;
    });
    label.htmlFor = optionId;
    label.append(input, createElement('span', '', size));
    options.append(label);
  });
  fieldset.append(options);

  const actions = createElement('div', 'related-size-actions');
  const cancelButton = createElement('button', 'related-size-cancel', 'Cancel');
  cancelButton.type = 'button';
  cancelButton.addEventListener('click', () => dialog.close());
  addButton.addEventListener('click', () => {
    const selectedSize = fieldset.querySelector('input:checked')?.value;
    if (!selectedSize) return;
    dialog.close();
    onConfirm(selectedSize);
  });
  actions.append(cancelButton, addButton);
  dialog.append(heading, fieldset, actions);

  return {
    dialog,
    open: () => {
      if (!dialog.open) dialog.showModal();
      fieldset.querySelector('input')?.focus();
    },
  };
}

function addToCart(product, quantity, status, size = '') {
  try {
    addProductToCart({ ...product, size }, quantity);
    status.textContent = `${product.title}${size ? ` (size ${size})` : ''} added to cart.`;
    window.location.assign('/pages/cart');
  } catch (error) {
    // eslint-disable-next-line no-console
    console.error('Unable to add product to cart.', error);
    status.textContent = `Unable to add ${product.title} to cart.`;
  }
}

function startImageCarouselOnHover(card, image, imageUrls, title) {
  if (imageUrls.length < 2) return;

  let currentIndex = 0;
  let carouselTimer;
  const stopCarousel = () => {
    window.clearInterval(carouselTimer);
    carouselTimer = undefined;
    currentIndex = 0;
    image.src = imageUrls[currentIndex];
    image.alt = title;
  };

  card.addEventListener('mouseenter', () => {
    if (carouselTimer || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    carouselTimer = window.setInterval(() => {
      if (!card.isConnected) {
        window.clearInterval(carouselTimer);
        carouselTimer = undefined;
        return;
      }
      currentIndex = (currentIndex + 1) % imageUrls.length;
      image.src = imageUrls[currentIndex];
      image.alt = `${title}, image ${currentIndex + 1} of ${imageUrls.length}`;
    }, 1400);
  });
  card.addEventListener('mouseleave', stopCarousel);
}

function createProductLink(product, imageUrl, indexedProductPaths) {
  const link = createElement('a', 'related-card-link');
  link.href = getProductDetailsPath(product, indexedProductPaths);

  const image = document.createElement('img');
  setProductImage(image, imageUrl, product.title);
  image.loading = 'lazy';
  link.append(image, createElement('h3', 'related-card-title', product.title));
  const meta = [product.brand, product.category].filter(Boolean).join(' | ');
  if (meta) link.append(createElement('p', 'related-card-meta', meta));
  link.append(createElement('p', 'related-card-price', formatPrice(product.price)));
  return link;
}

function updateBreadcrumb(block, product) {
  const categorySlug = String(product.categorySlug || '').trim().toLowerCase();
  const categoryLabel = categorySlug
    ? `${categorySlug[0].toUpperCase()}${categorySlug.slice(1)}`
    : String(product.category || 'Products');
  const categoryHref = categorySlug ? `/pages/categories/${categorySlug}` : '/pages/products';
  const breadcrumb = createBreadcrumb([
    { label: 'Home', href: '/' },
    { label: categoryLabel, href: categoryHref },
    { label: String(product.title || 'Product') },
  ]);
  if (!updatePageBreadcrumb(block, breadcrumb)) block.before(breadcrumb);
}

function getProductBySlug(rows, productSlug, categorySlug) {
  let matches = rows.filter((row) => getProductSlug(row) === productSlug);
  if (categorySlug) {
    matches = matches.filter((row) => (
      String(row.categorySlug || '').trim().toLowerCase() === categorySlug
    ));
  }
  if (matches.length <= 1) return matches[0];

  const titleMatches = matches.filter((row) => {
    const titleSlug = String(row.title || '').trim().toLowerCase();
    return titleSlug.replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') === productSlug;
  });
  if (titleMatches.length === 1) return titleMatches[0];
  throw new Error(`Product slug "${productSlug}" is ambiguous in the product sheet.`);
}

function createProductPage(
  block,
  product,
  relatedProducts,
  indexedProductPaths,
  authoredImageUrls,
) {
  const title = String(product.title || 'Product');
  const imageUrls = authoredImageUrls.length
    ? authoredImageUrls
    : [PRODUCT_PLACEHOLDER];
  if (authoredImageUrls.length) {
    const [firstImageUrl] = authoredImageUrls;
    product.images = authoredImageUrls;
    product.image = firstImageUrl;
  }
  const cartStatus = createElement('p', 'pdp-cart-status');
  cartStatus.setAttribute('role', 'status');
  cartStatus.setAttribute('aria-live', 'polite');

  const container = createElement('div', 'pdp-container');
  const gallery = createElement('div', 'pdp-gallery');
  const mainImage = document.createElement('img');
  setProductImage(mainImage, imageUrls[0], title);
  mainImage.loading = 'eager';
  const mainImageWrapper = createElement('div', 'pdp-main-image');
  mainImageWrapper.append(mainImage);

  const thumbnails = createElement('div', 'pdp-thumbnails');
  thumbnails.setAttribute('role', 'group');
  thumbnails.setAttribute('aria-label', `Images of ${title}`);
  imageUrls.forEach((imageUrl, index) => {
    const thumbnail = createElement('button', 'pdp-thumbnail');
    thumbnail.type = 'button';
    thumbnail.setAttribute('aria-label', `Show image ${index + 1} of ${title}`);
    thumbnail.setAttribute('aria-pressed', String(index === 0));
    const thumbnailImage = document.createElement('img');
    setProductImage(thumbnailImage, imageUrl, '');
    thumbnail.append(thumbnailImage);
    thumbnails.append(thumbnail);
    thumbnail.addEventListener('click', () => {
      mainImage.src = imageUrl;
      mainImage.alt = `${title} image ${index + 1}`;
      thumbnails.querySelectorAll('.pdp-thumbnail').forEach((button, buttonIndex) => {
        button.setAttribute('aria-pressed', String(buttonIndex === index));
      });
    });
  });
  gallery.append(mainImageWrapper, thumbnails);

  const info = createElement('div', 'pdp-info');
  info.append(
    createElement('p', 'pdp-brand', String(product.brand || '')),
    createElement('h1', 'pdp-title', title),
  );
  const rating = createElement('div', 'pdp-rating');
  rating.setAttribute('aria-label', 'Rated 5 out of 5 stars');
  rating.append(
    createElement('span', 'pdp-stars', '★★★★★'),
    createElement('span', 'pdp-review-count', '(120 reviews)'),
  );
  const currency = String(product.currency || 'USD').toUpperCase();
  const discountedPrice = Number(product.discountedPrice);
  const hasDiscount = Number.isFinite(discountedPrice)
    && discountedPrice >= 0
    && discountedPrice < Number(product.price);
  const purchasableProduct = hasDiscount
    ? { ...product, price: discountedPrice }
    : product;
  const price = createElement('p', 'pdp-price');
  price.append(createElement(
    'span',
    'pdp-current-price',
    formatPrice(hasDiscount ? discountedPrice : product.price, currency),
  ));
  if (hasDiscount) {
    price.append(
      document.createTextNode(' '),
      createElement('del', 'pdp-original-price', formatPrice(product.price, currency)),
    );
    if (Number.isFinite(Number(product.discountPercent))) {
      price.append(createElement('span', 'pdp-discount-percent', ` ${product.discountPercent}% off`));
    }
  }
  info.append(
    rating,
    price,
    createElement('p', 'pdp-description', product.description || 'Product description is not available.'),
  );
  const features = Array.isArray(product.features)
    ? product.features.map((feature) => String(feature).trim()).filter(Boolean)
    : [];
  if (features.length) {
    const featuresSection = createElement('section', 'pdp-features');
    featuresSection.append(createElement('h2', 'pdp-features-title', 'Features'));
    const featureList = createElement('ul', 'pdp-features-list');
    features.forEach((feature) => {
      featureList.append(createElement('li', '', feature));
    });
    featuresSection.append(featureList);
    info.append(featuresSection);
  }

  const quantityLabel = createElement('label', 'pdp-quantity-label', 'Quantity');
  const quantityInput = document.createElement('input');
  quantityInput.type = 'number';
  quantityInput.id = 'pdp-quantity';
  quantityInput.min = '1';
  quantityInput.step = '1';
  quantityInput.value = '1';
  quantityInput.setAttribute('aria-label', 'Quantity');
  quantityLabel.htmlFor = quantityInput.id;
  const quantityControls = createElement('div', 'pdp-quantity-controls');
  const decrement = createElement('button', 'pdp-quantity-button', '-');
  decrement.type = 'button';
  decrement.setAttribute('aria-label', 'Decrease quantity');
  const increment = createElement('button', 'pdp-quantity-button', '+');
  increment.type = 'button';
  increment.setAttribute('aria-label', 'Increase quantity');
  decrement.addEventListener('click', () => {
    quantityInput.value = String(Math.max(1, Number(quantityInput.value) - 1));
  });
  increment.addEventListener('click', () => {
    quantityInput.value = String(Math.max(1, Number(quantityInput.value) || 1) + 1);
  });
  quantityControls.append(decrement, quantityInput, increment);
  const quantity = createElement('div', 'pdp-quantity');
  quantity.append(quantityLabel, quantityControls);

  const addButton = createElement('button', 'pdp-add-cart', 'Add to Cart');
  addButton.type = 'button';
  let selectedSize = '';
  const sizeOptions = getProductSizeOptions(product);
  const sizeControls = sizeOptions
    ? createSizeSelector(product, sizeOptions, (size) => {
      selectedSize = size;
      addButton.disabled = false;
    })
    : null;
  addButton.disabled = Boolean(sizeControls);
  addButton.addEventListener('click', () => {
    if (sizeControls && !selectedSize) {
      cartStatus.textContent = 'Select a size before adding this item.';
      sizeControls.fieldset.querySelector('input').focus();
      return;
    }
    const requestedQuantity = Number(quantityInput.value);
    if (!Number.isSafeInteger(requestedQuantity) || requestedQuantity < 1) {
      cartStatus.textContent = 'Enter a quantity of 1 or more.';
      quantityInput.focus();
      return;
    }
    addToCart(purchasableProduct, requestedQuantity, cartStatus, selectedSize);
  });

  const wishlist = createElement('button', 'wishlist-link', 'Add to Wishlist');
  wishlist.type = 'button';
  wishlist.setAttribute('aria-pressed', 'false');
  const wishlistStatus = createElement('p', 'pdp-wishlist-status');
  wishlistStatus.setAttribute('role', 'status');
  wishlistStatus.setAttribute('aria-live', 'polite');
  const updateWishlistButton = (isSaved) => {
    wishlist.setAttribute('aria-pressed', String(isSaved));
    wishlist.textContent = isSaved ? 'Added to Wishlist' : 'Add to Wishlist';
  };
  try {
    updateWishlistButton(getWishlist().some((item) => item.id === String(product.id)));
  } catch (error) {
    // eslint-disable-next-line no-console
    console.error('Unable to read wishlist.', error);
    wishlist.disabled = true;
    wishlistStatus.textContent = 'Wishlist is unavailable right now.';
  }
  wishlist.addEventListener('click', () => {
    try {
      const isSaved = toggleWishlist(purchasableProduct);
      updateWishlistButton(isSaved);
      wishlistStatus.textContent = isSaved
        ? `${product.title} saved to your wishlist.`
        : `${product.title} removed from your wishlist.`;
    } catch (error) {
      // eslint-disable-next-line no-console
      console.error('Unable to update wishlist.', error);
      wishlistStatus.textContent = 'Unable to update your wishlist.';
    }
  });
  info.append(quantity);
  if (sizeControls) info.append(sizeControls.fieldset);
  info.append(addButton, wishlist, wishlistStatus);
  container.append(gallery, info);

  const accordion = createElement('section', 'pdp-accordion');
  accordion.setAttribute('aria-label', 'Product information');
  const details = document.createElement('details');
  details.open = true;
  const detailsSummary = createElement('summary', '', 'Product Details');
  details.append(detailsSummary, createElement(
    'p',
    '',
    product.description || 'Product description is not available.',
  ));

  const specifications = document.createElement('details');
  const specificationsSummary = createElement('summary', '', 'Specifications');
  const specificationList = createElement('dl', 'pdp-specifications');
  [
    ['Brand', product.brand],
    ['Category', product.category],
    ['Product ID', product.id],
    ['Availability', product.availability],
    ['SKU', product.sku],
    ['Warranty', product.warranty],
    ['In the box', product.inTheBox],
  ].forEach(([label, value]) => {
    if (!value) return;
    specificationList.append(
      createElement('dt', '', label),
      createElement('dd', '', String(value)),
    );
  });
  specifications.append(specificationsSummary, specificationList);

  const shipping = document.createElement('details');
  const shippingSummary = createElement('summary', '', 'Shipping & Returns');
  shipping.append(
    shippingSummary,
    createElement(
      'p',
      '',
      product.shipping || 'Shipping and return information is available at checkout.',
    ),
  );
  accordion.append(details, specifications, shipping);

  const relatedSection = createElement('section', 'related-products');
  relatedSection.setAttribute('aria-label', 'Related products');
  relatedSection.append(createElement('h2', '', 'Related Products'));
  const relatedGrid = createElement('div', 'related-grid');
  relatedProducts.forEach((relatedProduct) => {
    const article = createElement('article', 'related-card');
    const relatedImages = [PRODUCT_PLACEHOLDER];
    const relatedLink = createProductLink(
      relatedProduct,
      relatedImages[0],
      indexedProductPaths,
    );
    const relatedImage = relatedLink.querySelector('img');
    startImageCarouselOnHover(article, relatedImage, relatedImages, relatedProduct.title);
    fetchAuthoredProductImages(relatedProduct).then((authoredRelatedImages) => {
      if (authoredRelatedImages.length === 0) return;
      const [firstAuthoredRelatedImage] = authoredRelatedImages;
      relatedImages.splice(0, relatedImages.length, ...authoredRelatedImages);
      relatedProduct.images = authoredRelatedImages;
      relatedProduct.image = firstAuthoredRelatedImage;
      relatedImage.src = firstAuthoredRelatedImage;
      relatedImage.alt = relatedProduct.title;
    }).catch((error) => {
      // eslint-disable-next-line no-console
      console.error(`Unable to load authored images for ${relatedProduct.title}.`, error);
    });
    article.append(relatedLink);
    const relatedSizes = getProductSizeOptions(relatedProduct);
    const actions = createElement('div', 'related-card-actions');
    const relatedAddButton = createElement('button', 'related-add-cart', 'Add to Cart');
    relatedAddButton.type = 'button';
    if (relatedSizes) {
      const sizeDialog = createRelatedSizeDialog(relatedProduct, relatedSizes, (size) => {
        addToCart(relatedProduct, 1, cartStatus, size);
      });
      relatedAddButton.addEventListener('click', sizeDialog.open);
      article.append(sizeDialog.dialog);
    } else {
      relatedAddButton.addEventListener('click', () => addToCart(relatedProduct, 1, cartStatus));
    }

    const relatedWishlist = createElement('button', 'related-wishlist-button');
    relatedWishlist.type = 'button';
    relatedWishlist.append(createWishlistIcon());
    relatedWishlist.setAttribute('aria-pressed', 'false');
    relatedWishlist.setAttribute('aria-label', `Add ${relatedProduct.title} to wishlist`);
    const relatedWishlistStatus = createElement('p', 'related-wishlist-status');
    relatedWishlistStatus.setAttribute('role', 'status');
    relatedWishlistStatus.setAttribute('aria-live', 'polite');
    const updateRelatedWishlistButton = (isSaved) => {
      relatedWishlist.setAttribute('aria-pressed', String(isSaved));
      relatedWishlist.setAttribute(
        'aria-label',
        `${isSaved ? 'Remove' : 'Add'} ${relatedProduct.title} ${isSaved ? 'from' : 'to'} wishlist`,
      );
    };
    try {
      updateRelatedWishlistButton(getWishlist().some(
        (savedProduct) => savedProduct.id === String(relatedProduct.id),
      ));
    } catch (error) {
      // eslint-disable-next-line no-console
      console.error('Unable to read wishlist.', error);
      relatedWishlist.disabled = true;
      relatedWishlist.title = 'Wishlist is unavailable right now.';
      relatedWishlistStatus.textContent = 'Wishlist is unavailable right now.';
    }
    relatedWishlist.addEventListener('click', () => {
      try {
        const isSaved = toggleWishlist({
          ...relatedProduct,
          image: relatedImages[0],
        });
        updateRelatedWishlistButton(isSaved);
        relatedWishlistStatus.textContent = isSaved
          ? `${relatedProduct.title} saved to your wishlist.`
          : `${relatedProduct.title} removed from your wishlist.`;
      } catch (error) {
        // eslint-disable-next-line no-console
        console.error('Unable to update wishlist.', error);
        relatedWishlistStatus.textContent = 'Unable to update your wishlist.';
      }
    });
    article.append(relatedWishlist);
    actions.append(relatedAddButton, relatedWishlistStatus);
    article.append(actions);
    relatedGrid.append(article);
  });
  relatedSection.append(relatedGrid);

  block.replaceChildren(
    container,
    cartStatus,
    accordion,
    ...(relatedProducts.length ? [relatedSection] : []),
  );
  if (sizeControls) block.append(sizeControls.dialog);
  updateBreadcrumb(block, product);
}

export default async function decorate(block) {
  const authoredImageUrls = getAuthoredProductImages(block, window.location.href);
  const authoredProductDetails = getAuthoredProductDetails(block);
  const params = new URLSearchParams(window.location.search);
  const productRoute = window.location.pathname.match(/^\/pages\/products\/(.+?)\/?$/)?.[1];
  const routeSegments = productRoute?.split('/').filter(Boolean) || [];
  const categorySlug = (
    params.get('categorySlug')
    || (routeSegments.length > 1 ? routeSegments[0] : '')
  ).trim().toLowerCase();
  const loading = createElement('p', 'pdp-loading', 'Loading product...');
  loading.setAttribute('role', 'status');
  block.replaceChildren(loading);

  try {
    const routeSlug = routeSegments[routeSegments.length - 1];
    const productSlug = routeSlug ? decodeURIComponent(routeSlug).trim().toLowerCase() : '';
    const productId = params.get('productId');
    if (!productSlug && !productId) {
      throw new Error('The product detail URL must include a product slug or productId.');
    }

    const indexedProducts = await getIndexedProductRecords();
    const indexedProduct = productSlug
      ? getProductBySlug(indexedProducts, productSlug, categorySlug)
      : indexedProducts.find((row) => row.id === productId);
    if (!indexedProduct) {
      const identifier = productSlug ? `slug "${productSlug}"` : `ID "${productId}"`;
      throw new Error(`Product with ${identifier} is missing or incomplete in query-index.json.`);
    }
    const product = {
      ...indexedProduct,
      ...authoredProductDetails,
      name: authoredProductDetails.title || indexedProduct.name,
    };

    const productCategory = String(product.categorySlug || '').trim().toLowerCase();
    const relatedProducts = indexedProducts
      .filter((row) => (
        row.id !== product.id
        && String(row.categorySlug || '').trim().toLowerCase() === productCategory
      ))
      .slice(0, 3);

    const indexedProductPaths = await getIndexedProductPaths();
    document.title = `${product.title || 'Product'} | ShopEase`;
    createProductPage(
      block,
      product,
      relatedProducts,
      indexedProductPaths,
      authoredImageUrls,
    );
  } catch (error) {
    // eslint-disable-next-line no-console
    console.error('Unable to load the product details.', error);
    const errorMessage = error instanceof Error
      ? error.message
      : 'Product data could not be loaded from query-index.json.';
    const message = createElement('p', 'pdp-error', errorMessage);
    message.setAttribute('role', 'alert');
    block.replaceChildren(message);
  }
}
