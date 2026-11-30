'use strict';

const catalog = productCatalog;
const moodPicks = {
  after: 'embrace-lavender-eye',
  morning: 'daisy-sunflower',
  gift: 'teddy-roses'
};
const heart = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20S3 14.8 3 8.7A4.7 4.7 0 0 1 12 7a4.7 4.7 0 0 1 9 1.7c0 6.1-9 11.3-9 11.3Z"/></svg>';
const currency = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 });
const price = value => currency.format(value);
const byId = id => catalog.find(product => product.id === id);
const maxQuantity = 20;
const $ = selector => document.querySelector(selector);
const dialog = $('#store-panel');
const panelTitle = $('#panel-title');
const panelBody = $('#panel-body');
const toast = $('#toast');

function read(key, fallback) {
  try { return JSON.parse(localStorage.getItem('sinore-' + key)) ?? fallback; }
  catch { return fallback; }
}
function write(key, value) {
  try { localStorage.setItem('sinore-' + key, JSON.stringify(value)); }
  catch { /* Shopping remains available when local storage is blocked. */ }
}
const storedBag = read('bag', {});
const bag = Object.fromEntries(catalog.flatMap(product => {
  const count = Number(storedBag?.[product.id]);
  return Number.isInteger(count) && count > 0
    ? [[product.id, Math.min(maxQuantity, count)]] : [];
}));
const storedSaved = read('saved', []);
const saved = new Set(Array.isArray(storedSaved) ? storedSaved.filter(byId) : []);
let animateDetail = false;
let activeProduct = null;
let detailQuantity = 1;
let returnFocus = null;
let internalClose = false;
let toastTimer;

function productImage(product, eager = false) {
  return '<img src="' + product.image + '" alt="' + product.alt + '" width="510" height="510"' + (eager ? '' : ' loading="lazy"') + '>';
}
function saveButton(product) {
  const isSaved = saved.has(product.id);
  return '<button type="button" class="icon-btn save-button" data-save="' + product.id + '" aria-pressed="' + isSaved + '" aria-label="Save ' + product.name + ' to wishlist">' + heart + '</button>';
}
function productLink(product) {
  return '<button type="button" class="text-product" data-product="' + product.id + '">' + product.name + '</button>';
}
function addButton(product, className = 'quick-add', label = '+') {
  return '<button type="button" class="' + className + '" data-add="' + product.id + '" aria-label="Add ' + product.name + ' to cart">' + label + '</button>';
}
function renderRitualGallery() {
  const tiles = $('#ritual-tiles');
  tiles.innerHTML = catalog.map(product =>
    '<button type="button" class="ritual-tile" data-product="' + product.id + '" data-unveil aria-haspopup="dialog" aria-label="Open ' + product.name + '">' +
      '<span class="ritual-card"><span class="ritual-photo">' + productImage(product, true) + '</span>' +
        '<span class="ritual-caption"><span>' + product.name + '</span><span class="ritual-open" aria-hidden="true">+</span></span>' +
      '</span></button>').join('');

  if (matchMedia('(prefers-reduced-motion: reduce)').matches || !('IntersectionObserver' in window)) return;
  const observer = new IntersectionObserver(([entry]) => {
    if (!entry.isIntersecting) return;
    tiles.classList.add('is-arriving');
    observer.disconnect();
  }, { threshold: .14 });
  observer.observe(tiles);
}
function renderMood(mood) {
  const product = byId(moodPicks[mood]);
  $('#ritual').dataset.mood = mood;
  document.querySelectorAll('[data-mood-choice]').forEach(button =>
    button.setAttribute('aria-pressed', String(button.dataset.moodChoice === mood)));
  $('#mood-result').innerHTML = '<button type="button" class="mood-pick" data-product="' + product.id + '">Your pick · ' + product.name + '</button>';
}
function notify(message) {
  clearTimeout(toastTimer);
  toast.textContent = message;
  toast.classList.add('active');
  toastTimer = setTimeout(() => toast.classList.remove('active'), 2500);
}
function toggleSaved(id) {
  const product = byId(id);
  if (!product) return;
  if (saved.has(id)) saved.delete(id);
  else saved.add(id);
  write('saved', [...saved]);
  document.querySelectorAll('[data-save="' + id + '"]').forEach(button =>
    button.setAttribute('aria-pressed', String(saved.has(id))));
  if (dialog.dataset.view === 'saved' && dialog.open) {
    renderPanel('saved');
    (panelBody.querySelector('.remove-line') || dialog.querySelector('[data-close]')).focus();
  } else notify(saved.has(id) ? product.name + ' saved' : product.name + ' removed from wishlist');
}
function updateBagCount() {
  const count = Object.values(bag).reduce((sum, quantity) => sum + quantity, 0);
  $('.bag-count').textContent = String(count);
  $('.bag-toggle').setAttribute('aria-label', 'Cart, ' + count + (count === 1 ? ' item' : ' items'));
}
function setQuantity(id, count) {
  if (!byId(id)) return;
  if (count > 0) bag[id] = Math.min(maxQuantity, count);
  else delete bag[id];
  write('bag', bag);
  updateBagCount();
}
function bagItems() {
  return Object.entries(bag).map(([id, quantity]) => ({ product: byId(id), quantity }));
}
function quantityControl(product, count, context) {
  const attr = context === 'bag' ? 'data-quantity' : 'data-detail-quantity';
  const decrementDisabled = context === 'detail' && count === 1 ? ' disabled' : '';
  return '<div class="qty" role="group" aria-label="Quantity for ' + product.name + '">' +
    '<button type="button" ' + attr + '="-1" data-item="' + product.id + '" aria-label="Decrease quantity for ' + product.name + '"' + decrementDisabled + '>−</button><output>' + count + '</output>' +
    '<button type="button" ' + attr + '="1" data-item="' + product.id + '" aria-label="Increase quantity for ' + product.name + '"' + (count >= maxQuantity ? ' disabled' : '') + '>+</button></div>';
}
function panelItems(items, action) {
  return '<div class="panel-list">' + items.map(({ product, quantity }) => {
    const content = action === 'bag' ? quantityControl(product, quantity, 'bag') : '<p>' + product.kind + '</p><p>' + price(product.price) + '</p>';
    let controls = addButton(product);
    if (action === 'bag') {
      controls = '<strong>' + price(product.price * quantity) + '</strong><button class="linkish remove-line" type="button" data-remove="' + product.id + '" aria-label="Remove ' + product.name + ' from cart">Remove</button>';
    }
    if (action === 'saved') {
      controls += '<button class="linkish remove-line" type="button" data-save="' + product.id + '" aria-label="Remove ' + product.name + ' from wishlist">Remove</button>';
    }
    return '<div class="panel-item">' + productImage(product, true) + '<div>' + productLink(product) + content + '</div><div>' + controls + '</div></div>';
  }).join('') + '</div>';
}
function emptyState(message) {
  return '<div class="empty-state"><p>' + message + '</p><a class="button" href="#collections" data-close>Find your ritual</a></div>';
}
function renderSearch(value = '') {
  const words = value.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const items = words.length ? catalog.filter(product => words.every(word =>
    [product.name, product.kind, product.copy].join(' ').toLowerCase().includes(word))) : catalog.slice(0, 6);
  $('#search-results').innerHTML = items.length ? panelItems(items.map(product => ({ product })), 'search') :
    '<p class="small-outro">No matches. Try “teddy”, “daisy” or “roses”.</p>';
  $('#search-status').textContent = words.length ? items.length + (items.length === 1 ? ' result' : ' results') : 'Suggested products';
}
function bagMarkup() {
  const items = bagItems();
  if (!items.length) return emptyState('Your cart is empty.');
  return panelItems(items, 'bag') + subtotalMarkup(items) +
    '<button type="button" class="button checkout-primary" data-panel="checkout">Checkout</button>';
}
function subtotalMarkup(items) {
  const subtotal = items.reduce((sum, { product, quantity }) => sum + product.price * quantity, 0);
  return '<dl class="summary-list"><div><dt>Subtotal</dt><dd>' + price(subtotal) + '</dd></div></dl>';
}
function checkoutMarkup() {
  const items = bagItems();
  if (!items.length) return emptyState('Your cart is empty.');
  return '<form class="checkout-form" id="checkout-form" autocomplete="off" aria-describedby="checkout-note">' +
    '<p class="preview-note" id="checkout-note">Preview checkout. Use sample details to try it. Your information stays on this screen and no order is placed.</p>' +
    '<label class="field">Full name<input required maxlength="100"></label>' +
    '<label class="field">Email address<input type="email" required maxlength="254"></label>' +
    '<label class="field">Delivery PIN code<input inputmode="numeric" pattern="[1-9][0-9]{5}" maxlength="6" title="Enter a six-digit Indian PIN code" required></label>' +
    subtotalMarkup(items) +
    '<button type="submit" class="button checkout-primary">Review checkout</button>' +
    '<button type="button" class="linkish" data-panel="bag">Back to cart</button></form>';
}
function renderPanel(view) {
  dialog.dataset.view = view;
  const titles = { menu: 'Explore Sinroe', bag: 'Your cart', saved: 'Your wishlist', search: 'Search Sinroe', checkout: 'Checkout', review: 'Checkout review' };
  panelTitle.textContent = view === 'product' ? activeProduct.name : titles[view];
  switch (view) {
    case 'product': {
      const product = activeProduct;
      const motion = animateDetail ? ' data-unveil-style="' + product.reveal + '"' : '';
      const cover = animateDetail
        ? '<img class="ritual-detail-cover" src="' + product.image + '" alt="">'
        : '';
      panelBody.innerHTML = '<div class="product-detail ritual-detail"' + motion + '>' +
        '<div class="ritual-detail-media">' + cover +
          '<img class="detail-photo" src="' + product.detailImage + '" alt="' + product.detailAlt + '">' +
          '<span class="ritual-detail-sheen" aria-hidden="true"></span></div>' +
        '<div class="detail-copy"><p class="product-kind">' + product.kind + '</p>' +
          '<p class="detail-price">' + price(product.price) + '</p><p>' + product.copy + '</p>' +
          '<div class="detail-actions">' + quantityControl(product, detailQuantity, 'detail') +
            addButton(product, 'button', 'Add to cart') + saveButton(product) + '</div></div></div>';
      if (animateDetail) {
        const detail = panelBody.querySelector('.ritual-detail');
        const image = detail.querySelector('.detail-photo');
        image.decode().catch(() => {}).then(() => detail.classList.add('is-unveiled'));
      }
      break;
    }
    case 'search':
      panelBody.innerHTML = '<label class="field">Find a product<input type="search" id="product-search" placeholder="Try “teddy” or “daisy”" autocomplete="off"></label><p class="sr-only" id="search-status" aria-live="polite"></p><div id="search-results"></div>';
      renderSearch();
      break;
    case 'saved':
      panelBody.innerHTML = saved.size ? panelItems([...saved].map(id => ({ product: byId(id) })), 'saved') : emptyState('Save the pieces you want to come back to.');
      break;
    case 'bag':
      panelBody.innerHTML = bagMarkup();
      break;
    case 'checkout':
      panelBody.innerHTML = checkoutMarkup();
      break;
    case 'review':
      panelBody.innerHTML = '<div class="checkout-review"><p class="preview-note">Preview complete. Your details were cleared. Your cart is still available.</p>' +
        '<ul>' + bagItems().map(({ product, quantity }) => '<li>' + quantity + ' × ' + product.name + '</li>').join('') + '</ul>' +
        subtotalMarkup(bagItems()) +
        '<button type="button" class="button checkout-primary" data-panel="bag">Back to cart</button></div>';
      break;
    case 'menu':
      panelBody.innerHTML = '<nav class="panel-menu" aria-label="Mobile navigation"><a href="#collections" data-close>Find your ritual</a><a href="#ritual" data-close>The Mood Studio</a><button type="button" data-panel="saved">Your wishlist</button><a href="#help" data-close>Care & delivery</a></nav>';
      break;

  }
}
function openPanel(view, product = null, unveil = false) {
  if (!dialog.open) returnFocus = document.activeElement;
  if (product) {
    activeProduct = product;
    animateDetail = unveil && !matchMedia('(prefers-reduced-motion: reduce)').matches;
    detailQuantity = 1;
  }
  renderPanel(view);
  dialog.scrollTop = 0;
  if (!dialog.open) dialog.showModal();
  const focus = view === 'search' ? $('#product-search') : dialog.querySelector('[data-close]');
  focus.focus({ preventScroll: true });
}
function refreshBag(target) {
  renderPanel('bag');
  (panelBody.querySelector(target) ||
    dialog.querySelector('[data-close]')).focus({ preventScroll: true });
}
function closePanel(link) {
  internalClose = Boolean(link);
  dialog.close();
  if (link) {
    const destination = document.querySelector(link.hash);
    if (destination) {
      destination.setAttribute('tabindex', '-1');
      destination.focus({ preventScroll: true });
    }
  }
}

document.addEventListener('click', event => {
  const control = event.target.closest('button, a');
  if (!control) {
    if (event.target === dialog) closePanel();
    return;
  }
  const action = control.dataset;
  if ('close' in action) {
    closePanel(control.tagName === 'A' ? control : null);
    return;
  }
  if (action.moodChoice) renderMood(action.moodChoice);
  if (action.panel) openPanel(action.panel);
  if (action.product) openPanel('product', byId(action.product), 'unveil' in action);
  if (action.save) toggleSaved(action.save);
  if (action.add) {
    const inDetail = dialog.open && dialog.dataset.view === 'product';
    const count = bag[action.add] || 0;
    if (count < maxQuantity) {
      setQuantity(action.add, count + (inDetail ? detailQuantity : 1));
      if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
        $('.bag-count').animate([{ transform: 'scale(.75)' }, { transform: 'scale(1.32)' }, { transform: 'scale(1)' }], { duration: 420 });
      }
    }
    openPanel('bag');
  }
  if (action.quantity) {
    setQuantity(action.item, (bag[action.item] || 0) + Number(action.quantity));
    refreshBag('[data-quantity="' + action.quantity + '"][data-item="' + action.item + '"]:enabled');
  }
  if (action.remove) {
    setQuantity(action.remove, 0);
    refreshBag('.remove-line');
  }
  if (action.detailQuantity) {
    detailQuantity += Number(action.detailQuantity);
    const group = control.closest('.qty');
    group.querySelector('output').textContent = detailQuantity;
    group.querySelector('[data-detail-quantity="-1"]').disabled = detailQuantity === 1;
    group.querySelector('[data-detail-quantity="1"]').disabled = detailQuantity === maxQuantity;
    if (control.disabled) group.querySelector('button:enabled').focus();
  }

});
dialog.addEventListener('submit', event => {
  if (event.target.id !== 'checkout-form') return;
  event.preventDefault();
  openPanel('review');
});
dialog.addEventListener('close', () => {
  if (dialog.dataset.view === 'checkout' && !dialog.open) panelBody.replaceChildren();
  if (!internalClose) {
    if (returnFocus?.isConnected) returnFocus.focus({ preventScroll: true });
    else $('.bag-toggle').focus({ preventScroll: true });
  }
  internalClose = false;
});
document.addEventListener('input', event => {
  if (event.target.id === 'product-search') renderSearch(event.target.value);
});
renderRitualGallery();
renderMood('after');
updateBagCount();
