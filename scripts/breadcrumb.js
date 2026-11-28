export function createBreadcrumb(items) {
  const nav = document.createElement('nav');
  nav.className = 'ecommerce-breadcrumb';
  nav.setAttribute('aria-label', 'Breadcrumb');
  const list = document.createElement('ol');

  items.forEach((item, index) => {
    const listItem = document.createElement('li');
    const isCurrentPage = index === items.length - 1;
    if (!isCurrentPage && item.href) {
      const link = document.createElement('a');
      link.href = item.href;
      link.textContent = item.label;
      listItem.append(link);
    } else {
      const label = document.createElement('span');
      label.textContent = item.label;
      if (isCurrentPage) label.setAttribute('aria-current', 'page');
      listItem.append(label);
    }
    list.append(listItem);
  });

  nav.append(list);
  return nav;
}

export function updatePageBreadcrumb(block, breadcrumb) {
  const target = block.closest('main')?.querySelector('.breadcrumb > div > div');
  if (!target) return false;
  target.replaceChildren(breadcrumb);
  return true;
}
