import { getMetadata } from '../../scripts/aem.js';
import { CART_CHANGE_EVENT, CART_STORAGE_KEY, getCartCount } from '../../scripts/cart.js';
import getIndexedCategoryPaths from '../../scripts/query-index.js';
import { loadFragment } from '../fragment/fragment.js';

// media query match that indicates mobile/tablet width
const isDesktop = window.matchMedia('(min-width: 900px)');

function setMobileSearchOpen(nav, expanded, restoreFocus = false) {
  nav.classList.toggle('nav-search-open', expanded);
  nav.closest('header')?.classList.toggle('search-open', expanded);

  const searchToggle = nav.querySelector('.nav-tool-search');
  searchToggle.setAttribute('aria-expanded', String(expanded));
  searchToggle.setAttribute('aria-label', expanded ? 'Close search' : 'Open search');

  if (expanded) nav.querySelector('.nav-search-input').focus();
  else if (restoreFocus) searchToggle.focus();
}

/**
 * Closes the open nav dropdown (desktop) or the nav menu (mobile) on Escape
 * @param {KeyboardEvent} e keydown event
 */
function closeOnEscape(e) {
  if (e.code === 'Escape') {
    const nav = document.getElementById('nav');
    if (nav.classList.contains('nav-search-open')) {
      setMobileSearchOpen(nav, false, true);
      return;
    }
    const navSections = nav.querySelector('.nav-sections');
    if (!navSections) return;
    const navSectionExpanded = navSections.querySelector('[aria-expanded="true"]');
    if (navSectionExpanded && isDesktop.matches) {
      // eslint-disable-next-line no-use-before-define
      toggleAllNavSections(navSections);
      navSectionExpanded.focus();
    } else if (!isDesktop.matches && nav.getAttribute('aria-expanded') === 'true') {
      // eslint-disable-next-line no-use-before-define
      toggleMenu(nav, navSections);
      nav.querySelector('button').focus();
    }
  }
}

/**
 * Closes the open nav dropdown (desktop) or the nav menu (mobile) when focus leaves the nav
 * @param {FocusEvent} e focusout event
 */
function closeOnFocusLost(e) {
  const nav = e.currentTarget;
  if (!nav.contains(e.relatedTarget)) {
    if (nav.classList.contains('nav-search-open')) {
      setMobileSearchOpen(nav, false);
      return;
    }
    const navSections = nav.querySelector('.nav-sections');
    if (!navSections) return;
    const navSectionExpanded = navSections.querySelector('[aria-expanded="true"]');
    if (navSectionExpanded && isDesktop.matches) {
      // eslint-disable-next-line no-use-before-define
      toggleAllNavSections(navSections, false);
    } else if (!isDesktop.matches && nav.getAttribute('aria-expanded') === 'true') {
      // eslint-disable-next-line no-use-before-define
      toggleMenu(nav, navSections, false);
    }
  }
}

/**
 * Toggles all nav sections
 * @param {Element} sections The container element
 * @param {Boolean|string} expanded Whether the element should be expanded or collapsed
 */
function toggleAllNavSections(sections, expanded = false) {
  if (!sections) return;
  sections.querySelectorAll('.nav-drop > button').forEach((button) => {
    button.setAttribute('aria-expanded', expanded);
  });
}

/**
 * Toggles the entire nav
 * @param {Element} nav The container element
 * @param {Element} navSections The nav sections within the container element
 * @param {*} forceExpanded Optional param to force nav expand behavior when not null
 */
function toggleMenu(nav, navSections, forceExpanded = null) {
  const expanded = forceExpanded !== null ? !forceExpanded : nav.getAttribute('aria-expanded') === 'true';
  const button = nav.querySelector('.nav-hamburger button');
  document.body.style.overflowY = (expanded || isDesktop.matches) ? '' : 'hidden';
  // the desktop nav is always expanded, so aria-expanded only applies to the mobile menu
  if (isDesktop.matches) nav.removeAttribute('aria-expanded');
  else nav.setAttribute('aria-expanded', expanded ? 'false' : 'true');
  toggleAllNavSections(navSections, expanded || isDesktop.matches ? 'false' : 'true');
  button.setAttribute('aria-label', expanded ? 'Open navigation' : 'Close navigation');
}

function removeEmptyImageParagraph(image) {
  const paragraph = image.closest('p');
  let parent = image.parentElement;
  image.remove();

  if (parent?.tagName === 'PICTURE' && !parent.querySelector('img')) {
    const { parentElement } = parent;
    parent.remove();
    parent = parentElement;
  }

  while (parent && parent !== paragraph
    && parent.children.length === 0
    && !parent.textContent.trim()) {
    const { parentElement } = parent;
    parent.remove();
    parent = parentElement;
  }

  if (paragraph && paragraph.children.length === 0 && !paragraph.textContent.trim()) {
    paragraph.remove();
  }
}

function getAuthoredNavImage(nav, labels, iconLabel) {
  const expectedLabels = new Set(labels);
  const matches = [...nav.querySelectorAll('img')].filter((image) => (
    expectedLabels.has(image.alt.trim().toLowerCase())
  ));
  if (matches.length > 1) {
    // eslint-disable-next-line no-console
    console.warn(`Multiple DA-authored ${iconLabel} images found in /nav; using the first.`);
  }
  const [image] = matches;
  if (!image) {
    // eslint-disable-next-line no-console
    console.warn(`No DA-authored ${iconLabel} image found in /nav. Add an image with alt text "${labels[0]}".`);
    return null;
  }

  image.alt = '';
  removeEmptyImageParagraph(image);
  return image;
}

function removeAuthoredIconTokens(nav) {
  nav.querySelectorAll('span.icon').forEach((icon) => {
    const paragraph = icon.parentElement;
    icon.remove();
    if (paragraph?.tagName === 'P'
      && paragraph.children.length === 0
      && !paragraph.textContent.trim()) {
      paragraph.remove();
    }
  });
}

function setToolImage(link, image) {
  if (!image || link.contains(image)) return;
  const existingImage = link.querySelector('img');
  if (existingImage) existingImage.replaceWith(image);
  else link.prepend(image);
}

function createToolLink(name, label, href, image) {
  const link = document.createElement('a');
  link.className = `nav-tool-link nav-tool-${name}`;
  link.href = href;
  link.setAttribute('aria-label', label);
  if (image) link.append(image);

  const linkLabel = document.createElement('span');
  linkLabel.className = 'nav-tool-label';
  linkLabel.textContent = label;
  link.append(linkLabel);
  return link;
}

function createSearchToggle(tools, content, searchImage) {
  const existingToggle = tools.querySelector('.nav-tool-search');
  const toggle = document.createElement('button');
  toggle.className = 'nav-tool-link nav-tool-search';
  toggle.type = 'button';
  toggle.setAttribute('aria-label', 'Open search');
  toggle.setAttribute('aria-expanded', 'false');
  toggle.setAttribute('aria-controls', 'header-search-form');

  if (searchImage) {
    toggle.append(searchImage);
  }

  if (existingToggle) existingToggle.replaceWith(toggle);
  else content.append(toggle);

  return toggle;
}

function createSearchForm(searchImage) {
  const form = document.createElement('form');
  form.className = 'nav-search-form';
  form.id = 'header-search-form';
  form.action = '/pages/categories/footwear';
  form.method = 'get';
  form.setAttribute('role', 'search');

  const button = document.createElement('button');
  button.className = 'nav-search-button';
  button.type = 'submit';
  button.setAttribute('aria-label', 'Search');
  if (searchImage) button.append(searchImage.cloneNode(true));

  const input = document.createElement('input');
  input.className = 'nav-search-input';
  input.type = 'search';
  input.name = 'search';
  input.placeholder = 'Search for products, brands and more';
  input.setAttribute('aria-label', 'Search for products, brands and more');
  input.required = true;
  input.value = new URLSearchParams(window.location.search).get('search') || '';

  form.append(button, input);
  form.addEventListener('submit', (event) => {
    input.value = input.value.trim();
    if (!input.value) event.preventDefault();
  });
  return form;
}

function decorateNavTools(nav) {
  let tools = nav.querySelector('.nav-tools');
  if (!tools) {
    tools = document.createElement('div');
    tools.className = 'nav-tools';
    nav.append(tools);
  }

  const content = tools.querySelector('.default-content-wrapper') || tools;
  const searchImage = getAuthoredNavImage(nav, ['search', 'search icon'], 'search');
  const profileImage = getAuthoredNavImage(
    nav,
    ['profile', 'profile icon', 'account', 'account icon', 'my account', 'my account icon'],
    'profile',
  );
  const cartImage = getAuthoredNavImage(
    nav,
    ['cart', 'cart icon', 'shopping cart'],
    'cart',
  );
  removeAuthoredIconTokens(nav);
  const searchToggle = createSearchToggle(tools, content, searchImage);

  let accountLink = tools.querySelector('.nav-tool-account');
  if (!accountLink) {
    accountLink = createToolLink('account', 'My account', '/pages/account', profileImage);
    content.append(accountLink);
  }
  setToolImage(accountLink, profileImage);
  accountLink.href = '/pages/account';
  accountLink.setAttribute('aria-label', 'My account');

  let cartLink = tools.querySelector('.nav-tool-cart');
  if (!cartLink) {
    cartLink = createToolLink('cart', 'Cart', '/pages/cart', cartImage);
    content.append(cartLink);
  }
  setToolImage(cartLink, cartImage);
  cartLink.href = '/pages/cart';
  let cartCount = cartLink.querySelector('.nav-tool-cart-count');
  if (!cartCount) {
    cartCount = document.createElement('span');
    cartCount.className = 'nav-tool-cart-count';
    cartCount.setAttribute('aria-hidden', 'true');
    cartLink.append(cartCount);
  }

  content.append(searchToggle, accountLink, cartLink);

  const updateCartCount = () => {
    try {
      const count = getCartCount();
      cartCount.textContent = count > 99 ? '99+' : String(count);
      cartCount.hidden = count === 0;
      cartLink.setAttribute('aria-label', `Cart, ${count} ${count === 1 ? 'item' : 'items'}`);
    } catch (error) {
      // eslint-disable-next-line no-console
      console.error('Unable to read cart count.', error);
      cartCount.textContent = '!';
      cartCount.hidden = false;
      cartLink.setAttribute('aria-label', 'Cart count unavailable');
    }
  };
  updateCartCount();
  window.addEventListener(CART_CHANGE_EVENT, updateCartCount);
  window.addEventListener('storage', (event) => {
    if (event.key === CART_STORAGE_KEY || event.key === null) updateCartCount();
  });

  return searchToggle;
}

function normalizeNavLinks(navSections) {
  if (!navSections || navSections.querySelector('ul')) return;

  const links = [...navSections.querySelectorAll('a[href]')];
  if (!links.length) return;

  let wrapper = navSections.querySelector('.default-content-wrapper');
  if (!wrapper) {
    wrapper = document.createElement('div');
    wrapper.className = 'default-content-wrapper';
    navSections.replaceChildren(wrapper);
  }

  const list = document.createElement('ul');
  links.forEach((link) => {
    const item = document.createElement('li');
    item.append(link);
    list.append(item);
  });
  wrapper.replaceChildren(list);
}

/**
 * loads and decorates the header, mainly the nav
 * @param {Element} block The header block element
 */
export default async function decorate(block) {
  // load nav as fragment
  const navMeta = getMetadata('nav');
  const navPath = navMeta ? new URL(navMeta, window.location).pathname : '/nav';
  const fragment = await loadFragment(navPath);

  // decorate nav DOM
  block.textContent = '';
  const nav = document.createElement('nav');
  nav.id = 'nav';
  while (fragment.firstElementChild) nav.append(fragment.firstElementChild);

  const classes = ['brand', 'sections', 'tools'];
  classes.forEach((c, i) => {
    const section = nav.children[i];
    if (section) section.classList.add(`nav-${c}`);
  });

  const navBrand = nav.querySelector('.nav-brand');
  const brandLink = navBrand && navBrand.querySelector('.button');
  if (brandLink) {
    brandLink.className = '';
    const buttonContainer = brandLink.closest('.button-container');
    if (buttonContainer) buttonContainer.className = '';
  }

  const searchToggle = decorateNavTools(nav);
  const searchImage = searchToggle.querySelector('img');
  const searchForm = createSearchForm(searchImage);
  nav.append(searchForm);

  const navSections = nav.querySelector('.nav-sections');
  searchToggle.addEventListener('click', () => {
    if (isDesktop.matches) {
      searchForm.querySelector('input').focus();
      return;
    }
    if (nav.getAttribute('aria-expanded') === 'true') toggleMenu(nav, navSections);
    setMobileSearchOpen(nav, !nav.classList.contains('nav-search-open'));
  });

  if (navSections) {
    normalizeNavLinks(navSections);
    const indexedCategoryPaths = await getIndexedCategoryPaths();
    if (indexedCategoryPaths) {
      navSections.querySelectorAll('a[href]').forEach((link) => {
        const categoryPath = `/pages/categories/${link.textContent.trim().toLowerCase()}`;
        if (indexedCategoryPaths.has(categoryPath)) link.href = categoryPath;
      });
    }
    navSections.querySelectorAll(':scope .default-content-wrapper > ul > li').forEach((navSection) => {
      const subList = navSection.querySelector(':scope > ul');
      if (!subList) return;
      navSection.classList.add('nav-drop');
      // wrap the dropdown label in a button so it is announced as expandable
      const button = document.createElement('button');
      button.type = 'button';
      button.setAttribute('aria-expanded', false);
      [...navSection.childNodes].forEach((node) => {
        if (node !== subList) button.append(node);
      });
      navSection.prepend(button);
      button.addEventListener('click', () => {
        const expanded = button.getAttribute('aria-expanded') === 'true';
        if (isDesktop.matches) {
          button.focus();
          toggleAllNavSections(navSections);
        }
        button.setAttribute('aria-expanded', !expanded);
      });
    });
  }

  // hamburger for mobile
  const hamburger = document.createElement('div');
  hamburger.classList.add('nav-hamburger');
  hamburger.innerHTML = `<button type="button" aria-controls="nav" aria-label="Open navigation">
      <span class="nav-hamburger-icon"></span>
    </button>`;
  hamburger.addEventListener('click', () => {
    if (nav.classList.contains('nav-search-open')) setMobileSearchOpen(nav, false);
    toggleMenu(nav, navSections);
  });
  nav.prepend(hamburger);
  nav.setAttribute('aria-expanded', 'false');
  // prevent mobile nav behavior on window resize
  toggleMenu(nav, navSections, isDesktop.matches);
  window.addEventListener('keydown', closeOnEscape);
  nav.addEventListener('focusout', closeOnFocusLost);
  isDesktop.addEventListener('change', () => {
    if (isDesktop.matches && nav.classList.contains('nav-search-open')) {
      setMobileSearchOpen(nav, false);
    }
    toggleMenu(nav, navSections, isDesktop.matches);
  });

  const navWrapper = document.createElement('div');
  navWrapper.className = 'nav-wrapper';
  navWrapper.append(nav);
  block.append(navWrapper);
}
