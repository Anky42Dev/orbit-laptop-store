import { useEffect, useRef, useState } from 'react';
import type { CSSProperties, KeyboardEvent, PointerEvent, RefObject } from 'react';
import { Icon } from './icon';
import { LaptopRenderer } from './laptop';
import { disposeLaptop, loadLaptop, previewImage } from './obj';
import { products } from './parts';
import type { PartId, Product } from './parts';

type ViewerProps = {
  product: Product;
  exploded: boolean;
  inspected?: PartId;
  canvas: RefObject<HTMLCanvasElement | null>;
  onSelect: (product: Product) => void;
  onToggleAssembly: () => void;
  onInspect: (part: PartId) => void;
};

export function Viewer({ product, exploded, inspected, canvas, onSelect, onToggleAssembly, onInspect }: ViewerProps) {
  const renderer = useRef<LaptopRenderer | null>(null);
  const assemblyButton = useRef<HTMLButtonElement>(null);
  const spread = useRef(0);
  const press = useRef<{ id: number; x: number; y: number } | null>(null);
  const [available, setAvailable] = useState(true);
  const [load, setLoad] = useState<{ product: Product; state: 'ready' | 'failed' }>();
  const [retry, setRetry] = useState(0);
  const loadState = load?.product === product ? load.state : undefined;
  const unavailable = !available || loadState === 'failed';
  const status = !available ? 'Предпросмотр. Для вращения модели нужен WebGL 2.'
    : loadState === 'failed' ? '3D-файлы не загрузились.'
    : loadState === 'ready' ? '' : 'Загружаем 3D-модель…';

  useEffect(() => {
    const element = canvas.current;
    if (!element) return;
    let instance: LaptopRenderer;
    try {
      instance = new LaptopRenderer(element);
    } catch {
      setAvailable(false);
      return;
    }
    renderer.current = instance;
    const onLost = (event: Event) => {
      event.preventDefault();
      setAvailable(false);
    };
    const onRestored = () => {
      setAvailable(true);
      instance.requestDraw();
    };
    element.addEventListener('webglcontextlost', onLost);
    element.addEventListener('webglcontextrestored', onRestored);
    return () => {
      element.removeEventListener('webglcontextlost', onLost);
      element.removeEventListener('webglcontextrestored', onRestored);
      renderer.current = null;
      instance.dispose();
    };
  }, [canvas]);

  useEffect(() => {
    const instance = renderer.current;
    if (!instance) return;
    const request = new AbortController();
    setLoad(undefined);
    instance.clearLaptop();
    instance.reset();
    void loadLaptop(product.id, request.signal).then(model => {
      if (request.signal.aborted) {
        disposeLaptop(model);
        return;
      }
      instance.setLaptop(model);
      setLoad({ product, state: 'ready' });
    }).catch(() => {
      if (!request.signal.aborted) setLoad({ product, state: 'failed' });
    });
    return () => request.abort();
  }, [product, retry]);

  useEffect(() => {
    renderer.current?.highlight(inspected);
  }, [inspected, load]);

  useEffect(() => {
    const instance = renderer.current;
    const target = Number(exploded);
    if (!instance || spread.current === target) return;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      spread.current = target;
      instance.setSpread(target);
      instance.reset();
      return;
    }

    const from = spread.current;
    const start = performance.now();
    let frame: number;
    const animate = (now: number) => {
      const progress = Math.min(1, (now - start) / 430);
      spread.current = from + (target - from) * progress ** 2 * (3 - 2 * progress);
      instance.setSpread(spread.current);
      if (progress < 1) frame = requestAnimationFrame(animate);
    };
    instance.reset();
    frame = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(frame);
  }, [exploded]);

  function handleKey(event: KeyboardEvent<HTMLCanvasElement>) {
    const instance = renderer.current;
    if (!instance) return;
    switch (event.key) {
      case 'ArrowLeft': instance.rotate(-0.16, 0); break;
      case 'ArrowRight': instance.rotate(0.16, 0); break;
      case 'ArrowUp': instance.rotate(0, 0.13); break;
      case 'ArrowDown': instance.rotate(0, -0.13); break;
      case '+': instance.zoom(1 / 1.14); break;
      case '-': instance.zoom(1.14); break;
      case '0': instance.reset(); break;
      default: return;
    }
    event.preventDefault();
  }

  function handlePress(event: PointerEvent<HTMLCanvasElement>) {
    press.current = event.button === 0 && event.isPrimary
      ? { id: event.pointerId, x: event.clientX, y: event.clientY }
      : null;
  }

  function trackPress(event: PointerEvent<HTMLCanvasElement>) {
    const origin = press.current;
    if (origin && Math.hypot(origin.x - event.clientX, origin.y - event.clientY) > 6) {
      press.current = null;
    }
  }

  function handleRelease(event: PointerEvent<HTMLCanvasElement>) {
    const origin = press.current;
    press.current = null;
    if (!exploded || origin?.id !== event.pointerId) return;
    const part = renderer.current?.pick(event.clientX, event.clientY);
    if (part) onInspect(part);
  }

  return (
    <div className="workbench">
      <div className={unavailable ? 'viewer viewer-unavailable' : 'viewer'}
        style={{ '--viewer-glow': product.glow } as CSSProperties}>
        <div className="viewer-top">
          <span className="viewer-label"><Icon name="cube" /> 3D-МОДЕЛЬ</span>
          <button className="disassemble" ref={assemblyButton} type="button" aria-expanded={exploded}
            aria-controls="component-panel" onClick={onToggleAssembly}>
            <Icon name="layers" /> {exploded ? 'Собрать' : 'Разобрать'}
          </button>
        </div>
        <canvas id="laptop-view" ref={canvas} tabIndex={0} aria-label={`Интерактивная 3D-модель ${product.name}`}
          aria-describedby="viewer-help" onKeyDown={handleKey} onPointerDownCapture={handlePress}
          onPointerMoveCapture={trackPress} onPointerUpCapture={handleRelease}
          onPointerCancel={() => { press.current = null; }} />
        {(unavailable || loadState !== 'ready') && (
          <div className="viewer-fallback">
            <img alt={exploded ? `Компоненты ${product.name}` : product.name} width="600" height="345"
              src={previewImage(`${product.id}${exploded ? '-exploded' : ''}.webp`)} />
            <div className="viewer-fallback-status">
              <span role="status">{status}</span>
              {available && loadState === 'failed' && (
                <button type="button" onClick={() => {
                  assemblyButton.current?.focus();
                  setRetry(count => count + 1);
                }}>Повторить</button>
              )}
            </div>
          </div>
        )}
        <div className="viewer-controls" aria-label="Управление моделью">
          <button type="button" title="Приблизить" aria-label="Приблизить" onClick={() => renderer.current?.zoom(1 / 1.14)}>
            <Icon name="plus" />
          </button>
          <button type="button" title="Отдалить" aria-label="Отдалить" onClick={() => renderer.current?.zoom(1.14)}>
            <Icon name="minus" />
          </button>
          <button type="button" title="Сбросить вид" aria-label="Сбросить вид" onClick={() => renderer.current?.reset()}>
            <Icon name="rotate" />
          </button>
        </div>
        <div className="viewer-bottom">
          <div><strong>{product.name}</strong><small>{product.screen}</small></div>
          <p id="viewer-help"><Icon name="hand" /> {exploded ? 'Нажмите на компонент' : 'Перетащите для вращения'}</p>
        </div>
      </div>
      <div className="model-choices" role="group" aria-label="Модель ноутбука">
        {products.map(item => (
          <button key={item.id} type="button" aria-pressed={item === product} onClick={() => {
            if (item === product && loadState === 'failed') {
              setRetry(count => count + 1);
            }
            onSelect(item);
          }}>
            {item.name.replace('Orbit ', '')}
          </button>
        ))}
      </div>
    </div>
  );
}
