import { LaptopRenderer } from './laptop.js';
import { loadLaptop, previewImage } from './obj.js';
import { partIds, parts, products } from './parts.js';
import type { PartId } from './parts.js';

const icons = {
  orbit: '<circle cx="12" cy="12" r="5.5"/><ellipse cx="12" cy="12" rx="11" ry="4.5" transform="rotate(-37 12 12)"/><circle cx="18.6" cy="6.8" r="1" fill="currentColor"/>',
  cube: '<path d="m12 2 9 5v10l-9 5-9-5V7l9-5Z M3 7l9 5 9-5 M12 12v10"/>',
  bag: '<path d="M5 8h14l1 13H4L5 8Z M9 9V6a3 3 0 0 1 6 0v3"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  minus: '<path d="M5 12h14"/>',
  rotate: '<path d="M3 11a9 9 0 1 1 3.5 8 M3 5v6h6"/>',
  hand: '<path d="M8 12V5a1.5 1.5 0 0 1 3 0v5-6a1.5 1.5 0 0 1 3 0v6-4a1.5 1.5 0 0 1 3 0v5-2a1.5 1.5 0 0 1 3 0v5a7 7 0 0 1-14 1l-2-3a1.5 1.5 0 0 1 2.5-1.5L8 12Z"/>',
  grid: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
  layers: '<path d="m12 3 9 5-9 5-9-5 9-5Z M3 12l9 5 9-5 M3 16l9 5 9-5"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
} as const;
type Icon = keyof typeof icons;
const icon = (name: Icon) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[name]}</svg>`;
document.querySelectorAll<HTMLElement>('[data-icon]').forEach(element => {
  element.innerHTML = icon(element.dataset.icon as Icon);
});

const categories = ['Все', 'Ультрабуки', 'Для работы', 'Игровые'] as const;
type Category = typeof categories[number];
type Product = typeof products[number];

const price = (number: number) => `${number.toLocaleString('ru-RU')} сом`;
const get = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const canvas = get<HTMLCanvasElement>('laptop-view');
const catalog = get('products');
const filters = get('filters');
const dialog = get<HTMLDialogElement>('cart-dialog');
const toast = document.querySelector<HTMLDivElement>('.toast')!;
const viewer = canvas.closest<HTMLElement>('.viewer')!;
const fallback = get('viewer-fallback');
const viewerPreview = get<HTMLImageElement>('viewer-preview');
const viewerStatus = get('viewer-status');
const modelChoices = get('model-choices');
const componentPanel = get('component-panel');
const componentChoices = get('component-choices');
const componentDetails = get('component-details');
const disassemble = get<HTMLButtonElement>('disassemble');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const initial = { yaw: 0.42, pitch: 0.32, zoom: 1 };
let {yaw, pitch, zoom} = initial;
let selected = products[0];
let category: Category = 'Все';
let renderer: LaptopRenderer | undefined;
let modelRequest: AbortController | undefined;
let exploded = false;
let inspected: PartId | undefined;
let spread = 0;
let morph: {from: number; start: number} | undefined;
let animation = 0;
let toastTimer = 0;
const cart = new Map<string, number>();

try {
  const saved = JSON.parse(localStorage.getItem('orbit-cart') ?? '{}') as Record<string, unknown>;
  for (const {id} of products) {
    const quantity = saved?.[id];
    if (typeof quantity === 'number' && Number.isInteger(quantity) && quantity > 0) {
      cart.set(id, Math.min(quantity, 99));
    }
  }
} catch {
  // Storage can be disabled in private browsing.
}

function requestDraw() {
  if (!renderer || animation) return;
  animation = requestAnimationFrame(now => {
    animation = 0;
    if (morph) {
      const progress = Math.min(1, (now - morph.start) / 430);
      spread = morph.from + (Number(exploded) - morph.from) * progress ** 2 * (3 - 2 * progress);
      if (progress === 1) morph = undefined;
    }
    const ratio = Math.min(devicePixelRatio || 1, 2);
    const width = Math.round(canvas.clientWidth * ratio);
    const height = Math.round(canvas.clientHeight * ratio);
    if (canvas.width !== width) canvas.width = width;
    if (canvas.height !== height) canvas.height = height;
    renderer?.draw(yaw * (1 - spread * .52), pitch + spread * .21, zoom, spread, inspected);
    if (morph) requestDraw();
  });
}

function reset() {
  ({yaw, pitch, zoom} = initial);
  requestDraw();
}

function setZoom(next: number) {
  zoom = Math.max(0.7, Math.min(1.48, next));
  requestDraw();
}

function turn(dx: number, dy: number) {
  yaw = (yaw + dx) % (Math.PI * 2);
  pitch = Math.max(-1.35, Math.min(1.38, pitch + dy));
  requestDraw();
}

function updatePreview() {
  viewerPreview.src = previewImage(`${selected.id}${exploded ? '-exploded' : ''}.webp`);
  viewerPreview.alt = exploded ? `Компоненты ${selected.name}` : selected.name;
}

function updateComponentDetails() {
  componentChoices.querySelectorAll<HTMLButtonElement>('[data-part]').forEach(button => {
    button.setAttribute('aria-pressed', String(button.dataset.part === inspected));
  });
  if (!inspected) {
    componentDetails.innerHTML = `<h3>${selected.name}</h3><p>Выберите компонент, чтобы посмотреть его характеристики.</p>`;
    return;
  }
  const specs = selected.components[inspected].map(([name, value]) => `<div><dt>${name}</dt><dd>${value}</dd></div>`).join('');
  componentDetails.innerHTML = `<h3>${parts[inspected].name}</h3><dl>${specs}</dl>`;
}

function toggleAssembly() {
  exploded = !exploded;
  inspected = undefined;
  disassemble.setAttribute('aria-expanded', String(exploded));
  get('disassemble-label').textContent = exploded ? 'Собрать' : 'Разобрать';
  get('viewer-hint').textContent = exploded ? 'Нажмите на компонент' : 'Перетащите для вращения';
  componentPanel.hidden = !exploded;
  updateComponentDetails();
  updatePreview();
  if (reducedMotion.matches) {
    spread = Number(exploded);
    morph = undefined;
  } else {
    morph = {from: spread, start: performance.now()};
  }
  reset();
}
disassemble.addEventListener('click', toggleAssembly);

function inspect(part: PartId) {
  inspected = inspected === part ? undefined : part;
  updateComponentDetails();
  requestDraw();
}

for (const part of partIds) {
  const button = document.createElement('button');
  button.type = 'button';
  button.dataset.part = part;
  button.textContent = parts[part].name;
  button.addEventListener('click', () => inspect(part));
  componentChoices.append(button);
}
for (const product of products) {
  const button = document.createElement('button');
  button.type = 'button';
  button.dataset.model = product.id;
  button.textContent = product.name.replace('Orbit ', '');
  button.addEventListener('click', () => void select(product));
  modelChoices.append(button);
}

async function select(product: Product) {
  selected = product;
  inspected = undefined;
  get('viewer-name').textContent = product.name;
  get('viewer-spec').textContent = product.screen;
  viewer.style.setProperty('--viewer-glow', product.glow);
  modelChoices.querySelectorAll<HTMLButtonElement>('[data-model]').forEach(button => {
    button.setAttribute('aria-pressed', String(button.dataset.model === product.id));
  });
  updatePreview();
  updateComponentDetails();
  modelRequest?.abort();
  if (!renderer) return;
  const activeRenderer = renderer;
  const request = new AbortController();
  modelRequest = request;
  viewer.classList.remove('viewer-unavailable');
  viewerStatus.textContent = 'Загружаем 3D-модель…';
  fallback.hidden = false;
  activeRenderer.clearLaptop();
  reset();

  try {
    const model = await loadLaptop(product.id, request.signal);
    if (request.signal.aborted) return;
    activeRenderer.setLaptop(model);
    fallback.hidden = true;
    viewerStatus.textContent = '';
    requestDraw();
  } catch {
    if (request.signal.aborted) return;
    viewerStatus.textContent = '3D-файлы не загрузились. Выберите модель, чтобы повторить.';
    viewer.classList.add('viewer-unavailable');
  } finally {
    if (modelRequest === request) modelRequest = undefined;
  }
}

function renderProducts() {
  catalog.innerHTML = products.filter(product => category === 'Все' || product.category === category)
    .map(product => {
      return `
        <article class="product">
          <button class="product-preview" data-preview="${product.id}" aria-label="Открыть 3D-модель ${product.name}" style="--product-glow:${product.glow}">
            <img src="${previewImage(`${product.id}.webp`)}" alt="" width="600" height="345">
            <span class="view-tag">${icon('cube')} 3D-обзор</span>
          </button>
          <div class="product-info">
            <p class="product-category">${product.category}</p>
            <h3>${product.name}</h3>
            <p class="product-specs">${product.specs}</p>
            <div class="product-bottom"><strong>${price(product.price)}</strong><button class="add-button" data-add="${product.id}" aria-label="В корзину: ${product.name}">${icon('plus')}</button></div>
          </div>
        </article>`;
    }).join('');
}

function renderCart() {
  const items = products.filter(product => cart.has(product.id));
  const count = [...cart.values()].reduce((sum, quantity) => sum + quantity, 0);
  get('cart-count').textContent = String(count);
  document.querySelector('[data-cart-open]')?.setAttribute('aria-label', `Корзина, товаров: ${count}`);
  get('cart-summary').hidden = count === 0;
  get('cart-items').innerHTML = items.length ? items.map(product => {
    const quantity = cart.get(product.id)!;
    return `<div class="cart-item">
      <div><strong>${product.name}</strong><small>${price(product.price * quantity)}</small></div>
      <div class="quantity">
        <button data-change="${product.id}" data-delta="-1" aria-label="Уменьшить количество ${product.name}">${icon('minus')}</button>
        <span>${quantity}</span>
        <button data-change="${product.id}" data-delta="1" aria-label="Увеличить количество ${product.name}" ${quantity >= 99 ? 'disabled' : ''}>${icon('plus')}</button>
      </div>
    </div>`;
  }).join('') : '<p class="empty-cart">Корзина пока пуста.</p>';
  get('cart-total').textContent = price(items.reduce((total, product) => total + product.price * cart.get(product.id)!, 0));
}

function updateCart(product: Product, delta: number) {
  const quantity = Math.min(99, (cart.get(product.id) ?? 0) + delta);
  if (quantity > 0) cart.set(product.id, quantity);
  else cart.delete(product.id);
  try {
    localStorage.setItem('orbit-cart', JSON.stringify(Object.fromEntries(cart)));
  } catch {
    // The current tab can still use the cart.
  }
  renderCart();
}

function initializeViewer() {
  try {
    renderer = new LaptopRenderer(canvas);
  } catch {
    renderer = undefined;
  }
  if (!renderer) showUnavailableViewer();
  void select(selected);
}

function showUnavailableViewer() {
  modelRequest?.abort();
  renderer = undefined;
  viewerStatus.textContent = 'Предпросмотр. Для вращения модели нужен WebGL.';
  fallback.hidden = false;
  viewer.classList.add('viewer-unavailable');
}

canvas.addEventListener('webglcontextlost', event => {
  event.preventDefault();
  showUnavailableViewer();
});
canvas.addEventListener('webglcontextrestored', initializeViewer);
initializeViewer();
if (typeof ResizeObserver !== 'undefined') new ResizeObserver(requestDraw).observe(canvas);
else window.addEventListener('resize', requestDraw);

const pointers = new Map<number, {x: number; y: number}>();
let press: {id: number; x: number; y: number} | undefined;
const pinchDistance = () => {
  const [first, second] = pointers.values();
  return first && second ? Math.hypot(first.x - second.x, first.y - second.y) : 0;
};
canvas.addEventListener('pointerdown', event => {
  if (!renderer || event.button !== 0 || pointers.size >= 2) return;
  canvas.setPointerCapture(event.pointerId);
  pointers.set(event.pointerId, {x: event.clientX, y: event.clientY});
  press = pointers.size === 1 ? {id: event.pointerId, x: event.clientX, y: event.clientY} : undefined;
  canvas.classList.add('dragging');
});
canvas.addEventListener('pointermove', event => {
  const previous = pointers.get(event.pointerId);
  if (!previous) return;
  if (press && Math.hypot(press.x - event.clientX, press.y - event.clientY) > 6) press = undefined;
  const distance = pinchDistance();
  pointers.set(event.pointerId, {x: event.clientX, y: event.clientY});
  if (distance > 0) setZoom(zoom * pinchDistance() / distance);
  else turn((event.clientX - previous.x) * 0.011, (event.clientY - previous.y) * 0.009);
});
canvas.addEventListener('pointerup', event => {
  if (!exploded || press?.id !== event.pointerId) return;
  const bounds = canvas.getBoundingClientRect();
  const x = (event.clientX - bounds.left) / bounds.width;
  const y = (event.clientY - bounds.top) / bounds.height;
  if (x < 0 || x >= 1 || y < 0 || y >= 1) return;
  const part = renderer?.pick(x, y);
  if (part) inspect(part);
});
canvas.addEventListener('lostpointercapture', event => {
  if (press?.id === event.pointerId) press = undefined;
  pointers.delete(event.pointerId);
  if (!pointers.size) canvas.classList.remove('dragging');
});
canvas.addEventListener('wheel', event => {
  if (!renderer || (!event.ctrlKey && document.activeElement !== canvas)) return;
  event.preventDefault();
  setZoom(zoom * Math.exp(-event.deltaY * 0.0015));
}, {passive: false});
canvas.addEventListener('keydown', event => {
  const actions: Record<string, () => void> = {
    ArrowLeft: () => turn(-0.16, 0), ArrowRight: () => turn(0.16, 0),
    ArrowUp: () => turn(0, -0.13), ArrowDown: () => turn(0, 0.13),
    '+': () => setZoom(zoom * 1.14), '-': () => setZoom(zoom / 1.14), '0': reset,
  };
  const action = actions[event.key];
  if (!action || !renderer) return;
  event.preventDefault();
  action();
});
viewer.addEventListener('click', event => {
  const control = (event.target as Element).closest<HTMLButtonElement>('[data-view]')?.dataset.view;
  if (control === 'zoomIn') setZoom(zoom * 1.14);
  if (control === 'zoomOut') setZoom(zoom / 1.14);
  if (control === 'reset') reset();
});

for (const current of categories) {
  const button = document.createElement('button');
  button.textContent = current;
  button.setAttribute('aria-pressed', String(current === category));
  button.addEventListener('click', () => {
    filters.querySelector('[aria-pressed="true"]')?.setAttribute('aria-pressed', 'false');
    button.setAttribute('aria-pressed', 'true');
    category = current;
    renderProducts();
  });
  filters.append(button);
}
catalog.addEventListener('click', event => {
  const button = (event.target as Element).closest<HTMLButtonElement>('button');
  if (!button) return;
  const product = products.find(item => item.id === (button.dataset.preview ?? button.dataset.add));
  if (!product) return;
  if (button.dataset.preview) {
    void select(product);
    canvas.focus({preventScroll: true});
    viewer.closest('section')?.scrollIntoView({block: 'start'});
  } else {
    if ((cart.get(product.id) ?? 0) >= 99) {
      toast.textContent = 'Достигнут лимит количества';
    } else {
      updateCart(product, 1);
      toast.textContent = `${product.name} добавлен в корзину`;
    }
    toast.classList.add('visible');
    clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => toast.classList.remove('visible'), 2300);
  }
});

document.querySelector('[data-cart-open]')?.addEventListener('click', () => dialog.showModal());
document.querySelector('[data-cart-close]')?.addEventListener('click', () => dialog.close());
dialog.addEventListener('click', event => {
  if (event.target === dialog) {
    const bounds = dialog.getBoundingClientRect();
    if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) dialog.close();
    return;
  }
  const button = (event.target as Element).closest<HTMLButtonElement>('[data-change]');
  if (!button) return;
  const product = products.find(item => item.id === button.dataset.change);
  if (!product) return;
  updateCart(product, Number(button.dataset.delta));
  (dialog.querySelector<HTMLButtonElement>(`[data-change="${product.id}"][data-delta="${button.dataset.delta}"]:enabled`)
    ?? dialog.querySelector<HTMLButtonElement>('[data-change]:enabled')
    ?? dialog.querySelector<HTMLButtonElement>('[data-cart-close]'))?.focus();
});

renderCart();
renderProducts();
