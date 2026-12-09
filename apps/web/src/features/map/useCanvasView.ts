import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type RefObject } from "react";

export interface CanvasView {
  readonly x: number;
  readonly y: number;
  readonly k: number;
}

const MIN_ZOOM = 0.4;
const MAX_ZOOM = 2.5;
const clampZoom = (k: number) => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, k));

/**
 * Zoom (roda do mouse e botões) e pan (arrastar o fundo) do canvas.
 * A origem do mundo (0,0) começa no centro do contêiner.
 */
export function useCanvasView(containerRef: RefObject<HTMLDivElement | null>) {
  const [view, setView] = useState<CanvasView>({ x: 0, y: 0, k: 1 });
  const [panning, setPanning] = useState(false);
  const centered = useRef(false);
  const pan = useRef<{ pointerId: number; startX: number; startY: number; origin: CanvasView } | null>(null);

  const centerOrigin = useCallback(() => {
    const el = containerRef.current;
    if (el) setView({ x: el.clientWidth / 2, y: el.clientHeight / 2, k: 1 });
  }, [containerRef]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const observer = new ResizeObserver(() => {
      if (centered.current || el.clientWidth === 0) return;
      centered.current = true;
      centerOrigin();
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [containerRef, centerOrigin]);

  /** Zoom mantendo fixo o ponto (cx, cy), em pixels do contêiner. */
  const zoomAt = useCallback((factor: number, cx: number, cy: number) => {
    setView((v) => {
      const k = clampZoom(v.k * factor);
      const ratio = k / v.k;
      return { k, x: cx - (cx - v.x) * ratio, y: cy - (cy - v.y) * ratio };
    });
  }, []);

  const zoomBy = useCallback(
    (factor: number) => {
      const el = containerRef.current;
      if (el) zoomAt(factor, el.clientWidth / 2, el.clientHeight / 2);
    },
    [containerRef, zoomAt],
  );

  // Listener nativo e não passivo: o React registra `onWheel` como passivo e não deixaria impedir a rolagem da página.
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const rect = el.getBoundingClientRect();
      zoomAt(Math.exp(-e.deltaY * 0.0015), e.clientX - rect.left, e.clientY - rect.top);
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [containerRef, zoomAt]);

  const backgroundHandlers = {
    onPointerDown: (e: ReactPointerEvent<HTMLElement>) => {
      if (e.button !== 0) return;
      e.currentTarget.setPointerCapture(e.pointerId);
      pan.current = { pointerId: e.pointerId, startX: e.clientX, startY: e.clientY, origin: view };
      setPanning(true);
    },
    onPointerMove: (e: ReactPointerEvent<HTMLElement>) => {
      const p = pan.current;
      if (!p || p.pointerId !== e.pointerId) return;
      setView({ ...p.origin, x: p.origin.x + e.clientX - p.startX, y: p.origin.y + e.clientY - p.startY });
    },
    onPointerUp: (e: ReactPointerEvent<HTMLElement>) => {
      if (pan.current?.pointerId !== e.pointerId) return;
      pan.current = null;
      setPanning(false);
    },
  };

  return { view, panning, backgroundHandlers, zoomBy, reset: centerOrigin };
}
