import { useEffect, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import { createRoot } from 'react-dom/client';
import { Icon } from './icon';
import { previewImage } from './obj';
import { partIds, parts, products } from './parts';
import type { PartId, Product } from './parts';
import { Viewer } from './viewer';
import '../style.css';

const categories = ['Все', 'Ультрабуки', 'Для работы', 'Игровые'] as const;
type Category = typeof categories[number];
type Cart = Record<string, number>;

const price = (amount: number) => `${amount.toLocaleString('ru-RU')} сом`;

function readCart(): Cart {
  const cart: Cart = {};
  try {
    const saved: unknown = JSON.parse(localStorage.getItem('orbit-cart') ?? '{}');
    if (!saved || typeof saved !== 'object') return cart;
    for (const { id } of products) {
      const quantity = (saved as Record<string, unknown>)[id];
      if (typeof quantity === 'number' && Number.isInteger(quantity) && quantity > 0) {
        cart[id] = Math.min(quantity, 99);
      }
    }
  } catch {
    // The store also works when browser storage is unavailable.
  }
  return cart;
}

function Brand() {
  return (
    <a className="brand" href="#" aria-label="ORBIT, главная">
      <span className="brand-icon"><Icon name="orbit" /></span>ORBIT<span className="brand-dot">.</span>
    </a>
  );
}

function Components({ product, exploded, inspected, onInspect }: {
  product: Product;
  exploded: boolean;
  inspected?: PartId;
  onInspect: (part: PartId) => void;
}) {
  return (
    <section id="component-panel" className="component-panel" aria-labelledby="component-title" hidden={!exploded}>
      <div className="component-picker">
        <h2 id="component-title">Компоненты</h2>
        <div className="component-choices" role="group" aria-label="Компонент ноутбука">
          {partIds.map(part => (
            <button key={part} type="button" aria-pressed={part === inspected} onClick={() => onInspect(part)}>
              {parts[part].name}
            </button>
          ))}
        </div>
      </div>
      <div className="component-details" aria-live="polite">
        <h3>{inspected ? parts[inspected].name : product.name}</h3>
        {inspected ? (
          <dl>
            {product.components[inspected].map(([name, value]) => (
              <div key={name}><dt>{name}</dt><dd>{value}</dd></div>
            ))}
          </dl>
        ) : <p>Выберите компонент, чтобы посмотреть его характеристики.</p>}
      </div>
    </section>
  );
}

function ProductCard({ product, onPreview, onAdd }: {
  product: Product;
  onPreview: (product: Product) => void;
  onAdd: (product: Product) => void;
}) {
  return (
    <article className="product">
      <button className="product-preview" type="button" aria-label={`Открыть 3D-модель ${product.name}`}
        style={{ '--product-glow': product.glow } as CSSProperties} onClick={() => onPreview(product)}>
        <img src={previewImage(`${product.id}.webp`)} alt="" width="600" height="345" />
        <span className="view-tag"><Icon name="cube" /> 3D-обзор</span>
      </button>
      <div className="product-info">
        <p className="product-category">{product.category}</p>
        <h3>{product.name}</h3>
        <p className="product-specs">{product.specs}</p>
        <div className="product-bottom">
          <strong>{price(product.price)}</strong>
          <button className="add-button" type="button" aria-label={`В корзину: ${product.name}`} onClick={() => onAdd(product)}>
            <Icon name="plus" />
          </button>
        </div>
      </div>
    </article>
  );
}

function Store() {
  const [product, setProduct] = useState(products[0]);
  const [category, setCategory] = useState<Category>('Все');
  const [cart, setCart] = useState(readCart);
  const [exploded, setExploded] = useState(false);
  const [inspected, setInspected] = useState<PartId>();
  const [toast, setToast] = useState('');
  const [toastVisible, setToastVisible] = useState(false);
  const toastTimer = useRef<number>(0);
  const canvas = useRef<HTMLCanvasElement>(null);
  const hero = useRef<HTMLElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);

  const cartItems = products.filter(item => cart[item.id]);
  const count = cartItems.reduce((total, item) => total + cart[item.id], 0);
  const total = cartItems.reduce((sum, item) => sum + item.price * cart[item.id], 0);

  useEffect(() => {
    try {
      localStorage.setItem('orbit-cart', JSON.stringify(cart));
    } catch {
      // The in-memory cart remains usable.
    }
  }, [cart]);

  useEffect(() => () => window.clearTimeout(toastTimer.current), []);

  function select(item: Product) {
    setProduct(item);
    setInspected(undefined);
  }

  function preview(item: Product) {
    select(item);
    const viewer = canvas.current;
    viewer?.focus({ preventScroll: true });
    if (!viewer || document.activeElement !== viewer) {
      hero.current?.focus({ preventScroll: true });
    }
    hero.current?.scrollIntoView({ block: 'start' });
  }

  function changeQuantity(item: Product, delta: number) {
    setCart(current => {
      const next = { ...current };
      const quantity = Math.min(99, (next[item.id] ?? 0) + delta);
      if (quantity > 0) next[item.id] = quantity;
      else delete next[item.id];
      return next;
    });
  }

  function add(item: Product) {
    if ((cart[item.id] ?? 0) >= 99) {
      setToast('Достигнут лимит количества');
    } else {
      changeQuantity(item, 1);
      setToast(`${item.name} добавлен в корзину`);
    }
    setToastVisible(true);
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToastVisible(false), 2300);
  }

  function inspect(part: PartId) {
    setInspected(current => current === part ? undefined : part);
  }

  return (
    <>
      <header className="header">
        <div className="shell header-inner">
          <Brand />
          <nav aria-label="Навигация"><a href="#catalog">Каталог</a><a href="#viewer">3D-обзор</a></nav>
          <button type="button" className="cart-button" aria-label={`Корзина, товаров: ${count}`} onClick={() => dialog.current?.showModal()}>
            <Icon name="bag" /><span className="cart-label">Корзина</span><span id="cart-count">{count}</span>
          </button>
        </div>
      </header>
      <main className="shell">
        <section className="hero" id="viewer" ref={hero} tabIndex={-1} aria-labelledby="hero-title">
          <div className="hero-content">
            <p className="eyebrow"><Icon name="cube" /> ИНТЕРАКТИВНЫЙ 3D-ОБЗОР</p>
            <h1 id="hero-title">Ноутбук.<br /><em>Со всех<br className="desktop-break" /> сторон.</em></h1>
            <p className="hero-description">Поверните ноутбук, разберите его на компоненты и сравните, что внутри трёх моделей ORBIT.</p>
            <a className="primary" href="#catalog">Смотреть каталог <Icon name="grid" /></a>
          </div>
          <Viewer product={product} canvas={canvas} exploded={exploded} inspected={inspected} onSelect={select}
            onToggleAssembly={() => { setExploded(current => !current); setInspected(undefined); }} onInspect={inspect} />
          <Components product={product} exploded={exploded} inspected={inspected} onInspect={inspect} />
        </section>
        <section id="catalog" className="catalog" aria-labelledby="catalog-title">
          <div className="catalog-header">
            <h2 id="catalog-title">Ноутбуки</h2>
            <div className="filters" role="group" aria-label="Категории ноутбуков">
              {categories.map(item => (
                <button key={item} type="button" aria-pressed={item === category} onClick={() => setCategory(item)}>{item}</button>
              ))}
            </div>
          </div>
          <div className="products">
            {products.filter(item => category === 'Все' || category === item.category).map(item => (
              <ProductCard key={item.id} product={item} onPreview={preview} onAdd={add} />
            ))}
          </div>
        </section>
      </main>
      <footer className="footer">
        <div className="shell footer-inner"><Brand /><span>Демонстрационный магазин</span></div>
      </footer>
      <dialog id="cart-dialog" ref={dialog} aria-labelledby="cart-title" onClick={event => {
        if (event.target !== event.currentTarget) return;
        const bounds = event.currentTarget.getBoundingClientRect();
        if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) {
          event.currentTarget.close();
        }
      }}>
        <div className="dialog-heading">
          <h2 id="cart-title">Корзина</h2>
          <button type="button" className="icon-button" aria-label="Закрыть корзину" onClick={() => dialog.current?.close()}>
            <Icon name="close" />
          </button>
        </div>
        {cartItems.length === 0 ? <p className="empty-cart">Корзина пока пуста.</p> : (
          <>
            {cartItems.map(item => (
              <div className="cart-item" key={item.id}>
                <div><strong>{item.name}</strong><small>{price(item.price * cart[item.id])}</small></div>
                <div className="quantity">
                  <button type="button" aria-label={`Уменьшить количество ${item.name}`} onClick={() => {
                    if (cart[item.id] === 1) dialog.current?.querySelector<HTMLButtonElement>('.icon-button')?.focus();
                    changeQuantity(item, -1);
                  }}><Icon name="minus" /></button>
                  <span>{cart[item.id]}</span>
                  <button type="button" aria-label={`Увеличить количество ${item.name}`} disabled={cart[item.id] >= 99}
                    onClick={() => changeQuantity(item, 1)}><Icon name="plus" /></button>
                </div>
              </div>
            ))}
            <div className="total"><span>Итого</span><strong>{price(total)}</strong></div>
            <p className="demo-note">В демоверсии оплата и доставка недоступны.</p>
          </>
        )}
      </dialog>
      <div className={toastVisible ? 'toast visible' : 'toast'} role="status" aria-live="polite">{toast}</div>
    </>
  );
}

createRoot(document.getElementById('root')!).render(<Store />);
