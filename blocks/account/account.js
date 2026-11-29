import {
  ACCOUNT_SESSION_STORAGE_KEY,
  ACCOUNT_STORAGE_KEY,
  PROFILE_PHOTO_MAX_BYTES,
  getAddresses,
  getOrders,
  getProfile,
  getSignedInEmail,
  getWishlist,
  saveProfile,
  signIn,
  signOut,
  toggleWishlist,
} from '../../scripts/account.js';
import { createBreadcrumb, updatePageBreadcrumb } from '../../scripts/breadcrumb.js';

const PRODUCT_PLACEHOLDER = '/blocks/product-listing/images/product-placeholder.svg';
const SUPPORTED_ACCOUNT_TAB_KEYS = new Set([
  'profile',
  'orders',
  'wishlist',
  'addresses',
  'settings',
  'signout',
]);

function createElement(tagName, className, text) {
  const element = document.createElement(tagName);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

function formatPrice(price) {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 2,
  }).format(price);
}

function formatDate(date) {
  return new Intl.DateTimeFormat('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  }).format(new Date(date));
}

function reportInvalidAccountTab(reason) {
  // eslint-disable-next-line no-console
  console.warn(`Ignoring invalid account tab authoring: ${reason}`);
}

function getAccountTabs(block) {
  const authoredTabs = [];
  const seenKeys = new Set();

  [...block.children].forEach((row) => {
    const cells = [...row.children];
    if (cells.length < 2) return;

    const key = cells[0].textContent.trim().toLowerCase();
    const label = cells[1].textContent.trim();
    const iconCell = cells[2];
    const iconImage = iconCell?.querySelector('img');
    const iconLink = iconCell?.querySelector('a[href]');
    if (!key && !label && !iconImage && !iconLink) return;
    if (['key', 'tab key', 'tab'].includes(key)
      && ['label', 'tab name', 'name'].includes(label.toLowerCase())) return;
    if (!SUPPORTED_ACCOUNT_TAB_KEYS.has(key)) {
      reportInvalidAccountTab(`"${key || 'missing key'}" is not a supported tab key.`);
      return;
    }
    if (!label) {
      reportInvalidAccountTab(`the "${key}" tab is missing its label.`);
      return;
    }
    if (seenKeys.has(key)) {
      reportInvalidAccountTab(`"${key}" is authored more than once.`);
      return;
    }

    let iconSrc;
    const imagePath = iconImage?.getAttribute('src')?.trim()
      || iconLink?.getAttribute('href')?.trim();
    if (imagePath) {
      try {
        const iconUrl = new URL(imagePath, window.location.href);
        if (!['http:', 'https:'].includes(iconUrl.protocol)) {
          reportInvalidAccountTab(`the icon for "${key}" must use HTTP or HTTPS.`);
        } else {
          iconSrc = iconUrl.href;
        }
      } catch {
        reportInvalidAccountTab(`the icon URL for "${key}" is invalid.`);
      }
    }

    seenKeys.add(key);
    authoredTabs.push({
      key,
      label,
      iconSrc,
    });
  });

  return authoredTabs;
}

function createAccountTabIcon(tab) {
  if (!tab.iconSrc) return null;

  const icon = document.createElement('img');
  icon.src = tab.iconSrc;
  icon.alt = '';
  icon.setAttribute('aria-hidden', 'true');
  icon.addEventListener('error', () => {
    // eslint-disable-next-line no-console
    console.warn(`Unable to load the authored icon for account tab "${tab.key}".`);
    icon.remove();
  }, { once: true });
  return icon;
}

function createAccountInput(labelText, name, type, value, autocomplete) {
  const field = createElement('div', 'account-field');
  const id = `account-${name}`;
  const label = createElement('label', '', labelText);
  label.htmlFor = id;
  const input = document.createElement('input');
  input.id = id;
  input.name = name;
  input.type = type;
  input.value = value;
  input.placeholder = labelText;
  input.autocomplete = autocomplete;
  if (name !== 'phone') input.required = true;
  field.append(label, input);
  return field;
}

function createProductImage(imagePath, title) {
  const image = document.createElement('img');
  image.alt = title;
  image.loading = 'lazy';
  const placeholder = new URL(PRODUCT_PLACEHOLDER, window.location.origin).href;
  image.addEventListener('error', () => {
    if (image.src !== placeholder) image.src = placeholder;
  }, { once: true });

  try {
    const url = new URL(imagePath || placeholder, window.location.origin);
    if (!['http:', 'https:'].includes(url.protocol)) throw new Error('Unsupported product image URL.');
    image.src = url.href;
  } catch (error) {
    image.src = placeholder;
  }
  return image;
}

function createProductLink(product) {
  const link = createElement('a', 'account-product-image');
  const url = new URL('/pages/product-details', window.location.origin);
  url.searchParams.set('productId', product.id);
  if (product.categorySlug) url.searchParams.set('categorySlug', product.categorySlug);
  link.href = `${url.pathname}${url.search}`;
  link.append(createProductImage(product.image, product.title));
  return link;
}

function createProductRow(product, quantity, options = {}) {
  const row = createElement('li', 'account-product-row');
  const details = createElement('div', 'account-product-details');
  const title = createElement('a', 'account-product-title', product.title);
  const url = new URL('/pages/product-details', window.location.origin);
  url.searchParams.set('productId', product.id);
  if (product.categorySlug) url.searchParams.set('categorySlug', product.categorySlug);
  title.href = `${url.pathname}${url.search}`;
  details.append(title);
  if (product.brand) details.append(createElement('p', 'account-product-brand', product.brand));
  if (quantity) details.append(createElement('p', 'account-product-quantity', `Quantity: ${quantity}`));
  details.append(createElement(
    'strong',
    'account-product-price',
    formatPrice(product.price * (quantity || 1)),
  ));
  row.append(createProductLink(product), details);

  if (options.onRemove) {
    const remove = createElement('button', 'account-product-remove', 'Remove');
    remove.type = 'button';
    remove.setAttribute('aria-label', `Remove ${product.title} from wishlist`);
    remove.addEventListener('click', options.onRemove);
    row.append(remove);
  }
  return row;
}

function renderProfile(panel) {
  const profile = getProfile();
  const content = createElement('section', 'account-profile');
  content.append(createElement('h2', 'account-panel-title', 'Profile Information'));
  const avatar = createElement('div', 'account-avatar');
  let { profilePhoto } = profile;
  function renderAvatar() {
    avatar.replaceChildren();
    if (profilePhoto) {
      avatar.removeAttribute('aria-hidden');
      const image = document.createElement('img');
      image.src = profilePhoto;
      image.alt = 'Profile photo';
      avatar.append(image);
      return;
    }
    avatar.setAttribute('aria-hidden', 'true');
    avatar.append(createElement('span', 'account-avatar-head'), createElement('span', 'account-avatar-body'));
  }
  renderAvatar();
  const form = document.createElement('form');
  form.className = 'account-profile-form';
  const status = createElement('p', 'account-status');
  status.setAttribute('role', 'status');
  status.setAttribute('aria-live', 'polite');
  const photoField = createElement('div', 'account-photo-field');
  const photoLabel = createElement('label', '', 'Profile photo');
  photoLabel.htmlFor = 'account-profile-photo';
  const photoInput = document.createElement('input');
  photoInput.id = 'account-profile-photo';
  photoInput.name = 'profilePhotoFile';
  photoInput.type = 'file';
  photoInput.accept = 'image/jpeg,image/png,image/webp';
  const photoHelp = createElement('p', 'account-photo-help', 'JPG, PNG, or WebP. Maximum file size: 1 MB.');
  photoField.append(photoLabel, photoInput, photoHelp);
  form.append(
    avatar,
    photoField,
    createAccountInput('Full Name', 'fullName', 'text', profile.fullName, 'name'),
    createAccountInput('Email', 'email', 'email', profile.email, 'email'),
    createAccountInput('Phone', 'phone', 'tel', profile.phone, 'tel'),
  );
  const save = createElement('button', 'account-save', 'Save Changes');
  save.type = 'submit';
  form.append(save, status);
  let photoReadSequence = 0;
  photoInput.addEventListener('change', () => {
    const [file] = photoInput.files;
    if (!file) return;
    photoReadSequence += 1;
    const currentRead = photoReadSequence;
    save.disabled = false;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      status.textContent = 'Choose a JPG, PNG, or WebP image.';
      photoInput.value = '';
      return;
    }
    if (file.size > PROFILE_PHOTO_MAX_BYTES) {
      status.textContent = 'Choose an image smaller than 1 MB.';
      photoInput.value = '';
      return;
    }

    const reader = new FileReader();
    save.disabled = true;
    status.textContent = 'Loading photo...';
    reader.addEventListener('load', () => {
      if (currentRead !== photoReadSequence) return;
      if (typeof reader.result !== 'string') {
        save.disabled = false;
        status.textContent = 'Unable to load this photo. Please try another image.';
        return;
      }
      profilePhoto = reader.result;
      renderAvatar();
      save.disabled = false;
      status.textContent = 'Photo ready. Save changes to keep it.';
    });
    reader.addEventListener('error', () => {
      if (currentRead !== photoReadSequence) return;
      // eslint-disable-next-line no-console
      console.error('Unable to read profile photo.', reader.error);
      save.disabled = false;
      status.textContent = 'Unable to load this photo. Please try another image.';
    });
    try {
      reader.readAsDataURL(file);
    } catch (error) {
      // eslint-disable-next-line no-console
      console.error('Unable to read profile photo.', error);
      save.disabled = false;
      status.textContent = 'Unable to load this photo. Please try another image.';
    }
  });
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const data = new FormData(form);
    try {
      saveProfile({
        fullName: data.get('fullName'),
        email: data.get('email'),
        phone: data.get('phone'),
        profilePhoto,
      });
      status.textContent = 'Profile saved.';
    } catch (error) {
      // eslint-disable-next-line no-console
      console.error('Unable to save profile.', error);
      status.textContent = 'Unable to save your profile. Please try again.';
    }
  });
  content.append(form);
  panel.replaceChildren(content);
}

function renderOrders(panel) {
  const content = createElement('section', 'account-orders');
  content.append(createElement('h2', 'account-panel-title', 'My Orders'));
  const orders = getOrders();
  if (orders.length === 0) {
    content.append(createElement('p', 'account-empty', 'You have not placed any orders yet.'));
    panel.replaceChildren(content);
    return;
  }

  const orderList = createElement('div', 'account-order-list');
  orders.forEach((order) => {
    const card = createElement('article', 'account-order');
    const heading = createElement('div', 'account-order-heading');
    const orderInfo = createElement('div', 'account-order-info');
    orderInfo.append(
      createElement('strong', '', `Order ${order.id}`),
      createElement('span', '', formatDate(order.placedAt)),
    );
    const status = createElement('span', 'account-order-status', order.status);
    heading.append(orderInfo, status);
    const items = createElement('ul', 'account-order-items');
    order.items.forEach((item) => items.append(createProductRow(item, item.quantity)));
    const total = createElement('p', 'account-order-total');
    total.append(
      createElement('span', '', 'Total'),
      createElement('strong', '', formatPrice(order.total)),
    );
    card.append(heading, items, total);
    orderList.append(card);
  });
  content.append(orderList);
  panel.replaceChildren(content);
}

function renderWishlist(panel, rerender) {
  const content = createElement('section', 'account-wishlist');
  content.append(createElement('h2', 'account-panel-title', 'Wishlist'));
  const wishlist = getWishlist();
  if (wishlist.length === 0) {
    content.append(createElement('p', 'account-empty', 'Your wishlist is empty.'));
    panel.replaceChildren(content);
    return;
  }

  const list = createElement('ul', 'account-product-list');
  wishlist.forEach((product) => {
    list.append(createProductRow(product, 0, {
      onRemove: () => {
        try {
          toggleWishlist(product);
          rerender();
        } catch (error) {
          // eslint-disable-next-line no-console
          console.error('Unable to remove wishlist item.', error);
        }
      },
    }));
  });
  content.append(list);
  panel.replaceChildren(content);
}

function renderAddresses(panel) {
  const content = createElement('section', 'account-addresses');
  content.append(createElement('h2', 'account-panel-title', 'Addresses'));
  const addresses = getAddresses();
  if (addresses.length === 0) {
    content.append(createElement('p', 'account-empty', 'Saved checkout addresses will appear here.'));
    panel.replaceChildren(content);
    return;
  }

  const list = createElement('div', 'account-address-list');
  addresses.forEach((address) => {
    const card = createElement('article', 'account-address-card');
    card.append(
      createElement('h3', 'account-address-name', address.fullName),
      createElement('p', '', address.streetAddress),
      createElement('p', '', `${address.city}, ${address.state} ${address.postalCode}`),
      createElement('p', '', address.country),
      createElement('p', '', address.email),
    );
    list.append(card);
  });
  content.append(list);
  panel.replaceChildren(content);
}

function renderSignOut(panel, rerender) {
  const content = createElement('section', 'account-session');
  const email = getSignedInEmail();
  if (email) {
    content.append(
      createElement('h2', 'account-panel-title', 'You are signed in'),
      createElement('p', 'account-session-email', email),
    );
    const status = createElement('p', 'account-status');
    status.setAttribute('role', 'status');
    status.setAttribute('aria-live', 'polite');
    const button = createElement('button', 'account-save', 'Sign Out');
    button.type = 'button';
    button.addEventListener('click', () => {
      try {
        signOut();
        rerender();
      } catch (error) {
        // eslint-disable-next-line no-console
        console.error('Unable to sign out.', error);
        status.textContent = 'Unable to sign out. Please try again.';
      }
    });
    content.append(button, status);
    panel.replaceChildren(content);
    return;
  }

  content.append(createElement('h2', 'account-panel-title', 'Sign in'));
  const form = document.createElement('form');
  form.className = 'account-session-form';
  const emailField = createAccountInput('Email', 'sessionEmail', 'email', '', 'email');
  const emailInput = emailField.querySelector('input');
  emailInput.autocomplete = 'email';
  const status = createElement('p', 'account-status');
  status.setAttribute('role', 'status');
  status.setAttribute('aria-live', 'polite');
  const button = createElement('button', 'account-save', 'Sign In');
  button.type = 'submit';
  form.append(emailField, button, status);
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    try {
      signIn(emailInput.value);
      rerender();
    } catch (error) {
      status.textContent = error.message;
    }
  });
  content.append(form);
  panel.replaceChildren(content);
}

export default function decorate(block) {
  const accountTabs = getAccountTabs(block);
  if (!accountTabs.length) {
    const message = createElement(
      'p',
      'account-error',
      'No valid account tabs are configured. Add at least one valid tab row in Document Authoring.',
    );
    message.setAttribute('role', 'alert');
    block.replaceChildren(message);
    return;
  }

  const page = createElement('div', 'account-page');
  const breadcrumb = createBreadcrumb([{ label: 'Home', href: '/' }, { label: 'My Account' }]);
  if (!updatePageBreadcrumb(block, breadcrumb)) page.append(breadcrumb);

  const layout = createElement('div', 'account-layout');
  const tabList = createElement('nav', 'account-tabs');
  tabList.setAttribute('role', 'tablist');
  tabList.setAttribute('aria-label', 'My Account');
  tabList.setAttribute('aria-orientation', 'vertical');
  const panel = createElement('div', 'account-panel');
  panel.id = 'account-panel';
  panel.setAttribute('role', 'tabpanel');
  panel.setAttribute('tabindex', '0');
  let activeTab = accountTabs[0].key;
  function renderActiveTab() {
    panel.setAttribute('aria-labelledby', `account-tab-${activeTab}`);
    try {
      if (activeTab === 'profile') renderProfile(panel);
      else if (activeTab === 'orders') renderOrders(panel);
      else if (activeTab === 'wishlist') renderWishlist(panel, renderActiveTab);
      else if (activeTab === 'addresses') renderAddresses(panel);
      else if (activeTab === 'signout') renderSignOut(panel, renderActiveTab);
      else panel.replaceChildren();
    } catch (error) {
      // eslint-disable-next-line no-console
      console.error('Unable to load account section.', error);
      const message = createElement('p', 'account-error', 'Unable to load this account section. Please try again.');
      message.setAttribute('role', 'alert');
      panel.replaceChildren(message);
    }
  }

  const tabs = accountTabs.map((tab) => {
    const { key, label } = tab;
    const button = createElement('button', 'account-tab');
    button.type = 'button';
    button.id = `account-tab-${key}`;
    button.setAttribute('role', 'tab');
    button.setAttribute('aria-controls', panel.id);
    button.setAttribute('aria-selected', String(key === activeTab));
    button.tabIndex = key === activeTab ? 0 : -1;
    const icon = createAccountTabIcon(tab);
    if (icon) button.append(icon);
    button.append(createElement('span', 'account-tab-label', label));
    button.addEventListener('click', () => {
      activeTab = key;
      tabs.forEach((tabButton) => {
        const selected = tabButton === button;
        tabButton.setAttribute('aria-selected', String(selected));
        tabButton.tabIndex = selected ? 0 : -1;
      });
      renderActiveTab();
    });
    tabList.append(button);
    return button;
  });

  tabList.addEventListener('keydown', (event) => {
    const currentIndex = tabs.indexOf(document.activeElement);
    let nextIndex = currentIndex;
    if (event.key === 'ArrowDown' || event.key === 'ArrowRight') nextIndex = (currentIndex + 1) % tabs.length;
    else if (event.key === 'ArrowUp' || event.key === 'ArrowLeft') nextIndex = (currentIndex - 1 + tabs.length) % tabs.length;
    else if (event.key === 'Home') nextIndex = 0;
    else if (event.key === 'End') nextIndex = tabs.length - 1;
    else return;
    event.preventDefault();
    tabs[nextIndex].focus();
    tabs[nextIndex].click();
  });

  layout.append(tabList, panel);
  page.append(layout);
  block.replaceChildren(page);
  renderActiveTab();
  window.addEventListener('storage', (event) => {
    if ([ACCOUNT_STORAGE_KEY, ACCOUNT_SESSION_STORAGE_KEY, null].includes(event.key)) {
      renderActiveTab();
    }
  });
}
