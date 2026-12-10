"use client";

/**
 * ProductImageViewer — full-screen image viewer for the product page gallery.
 *
 * Opened by clicking the main image in ProductGallery. A native modal <dialog>
 * (focus is trapped, Esc closes, focus returns to the main image on close).
 *
 * Zoom (100%–500%), always towards the pointer / gesture centre:
 *   - Mouse wheel or trackpad pinch.
 *   - Click / tap: zoom in on that point; click again to fit the image.
 *   - Touch: pinch with two fingers.
 *   - Toolbar: − / slider / + and a "fit" button; keys + / − / 0.
 * Moving around while zoomed: drag (mouse or finger), arrow keys, or click /
 * drag in the mini-map. Panning stops at the image edges.
 * Navigation: ‹ › buttons, thumbnail strip, ←/→ keys and swipe when not zoomed.
 * Changing image resets the zoom.
 *
 * The view (scale + offset) lives in a ref and is written straight to the
 * layer's transform, so wheel and drag updates don't wait for React renders;
 * `zoom` state only drives the toolbar.
 *
 * Styles: .pdp-viewer* in globals.css.
 */

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import Image from "next/image";
import { isUnoptimizedImage } from "@/features/storefront/utils/image-src";

const MIN_ZOOM = 1;
const MAX_ZOOM = 5;
const CLICK_ZOOM = 2.5;
const BUTTON_FACTOR = 1.5;
const KEY_PAN_PX = 80;
const SWIPE_PX = 60;
const DRAG_THRESHOLD_PX = 5;

interface View {
  s: number;
  x: number;
  y: number;
}

interface Gesture {
  startX: number;
  startY: number;
  viewX: number;
  viewY: number;
  moved: boolean;
  pinchDistance?: number;
  pinchScale?: number;
}

const clampZoom = (s: number) => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, s));

/** Keep one axis of the image inside the stage: centred if smaller, edge-to-edge if larger. */
function clampAxis(
  position: number,
  scale: number,
  offset: number,
  size: number,
  viewport: number,
) {
  const scaled = size * scale;
  if (scaled <= viewport) return (viewport - scaled) / 2 - offset * scale;
  return Math.min(
    -offset * scale,
    Math.max(viewport - (offset + size) * scale, position),
  );
}

export default function ProductImageViewer({
  images,
  productName,
  index,
  onIndexChange,
  onClose,
}: {
  images: string[];
  productName: string;
  index: number;
  onIndexChange: (index: number) => void;
  onClose: () => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const layerRef = useRef<HTMLDivElement>(null);
  const minimapViewRef = useRef<HTMLSpanElement>(null);
  const thumbListRef = useRef<HTMLUListElement>(null);
  const focusThumbRef = useRef(false);

  const viewRef = useRef<View>({ s: 1, x: 0, y: 0 });
  const stageSizeRef = useRef({ w: 0, h: 0 });
  const naturalSizeRef = useRef<{ w: number; h: number } | null>(null);
  const pointersRef = useRef(new Map<number, { x: number; y: number }>());
  const gestureRef = useRef<Gesture | null>(null);
  const minimapDragRef = useRef(false);

  const [zoom, setZoom] = useState(MIN_ZOOM);
  const [dragging, setDragging] = useState(false);
  const [imageAspect, setImageAspect] = useState(1);

  const total = images.length;
  const hasMany = total > 1;
  const isZoomed = zoom > MIN_ZOOM + 0.001;

  // ── View maths ────────────────────────────────────────────────────────────

  /** Where the image sits inside the stage at 100% (object-fit: contain). */
  const fittedRect = () => {
    const { w, h } = stageSizeRef.current;
    const natural = naturalSizeRef.current;
    if (!natural || !natural.w || !natural.h || !w || !h)
      return { ox: 0, oy: 0, iw: w, ih: h };
    const fit = Math.min(w / natural.w, h / natural.h);
    const iw = natural.w * fit;
    const ih = natural.h * fit;
    return { ox: (w - iw) / 2, oy: (h - ih) / 2, iw, ih };
  };

  /** Clamp a view, write it to the DOM and update the mini-map and toolbar. */
  const applyView = (next: View, animate = false) => {
    const { w, h } = stageSizeRef.current;
    const { ox, oy, iw, ih } = fittedRect();
    const s = clampZoom(next.s);
    const view = {
      s,
      x: clampAxis(next.x, s, ox, iw, w),
      y: clampAxis(next.y, s, oy, ih, h),
    };
    viewRef.current = view;

    const layer = layerRef.current;
    if (layer) {
      layer.classList.toggle("is-animating", animate);
      layer.style.transform = `translate(${view.x}px, ${view.y}px) scale(${view.s})`;
    }

    const box = minimapViewRef.current;
    if (box && iw && ih) {
      const left = view.x + ox * s;
      const top = view.y + oy * s;
      const width = iw * s;
      const height = ih * s;
      const x0 = Math.max(0, -left / width);
      const x1 = Math.min(1, (w - left) / width);
      const y0 = Math.max(0, -top / height);
      const y1 = Math.min(1, (h - top) / height);
      box.style.left = `${x0 * 100}%`;
      box.style.top = `${y0 * 100}%`;
      box.style.width = `${(x1 - x0) * 100}%`;
      box.style.height = `${(y1 - y0) * 100}%`;
    }

    setZoom(s);
  };

  /** Zoom to `scale`, keeping the stage point (px, py) fixed on screen. */
  const zoomAt = (scale: number, px: number, py: number, animate = false) => {
    const view = viewRef.current;
    const s = clampZoom(scale);
    const k = s / view.s;
    applyView(
      { s, x: px - (px - view.x) * k, y: py - (py - view.y) * k },
      animate,
    );
  };

  const zoomAtCentre = (scale: number, animate = true) => {
    const { w, h } = stageSizeRef.current;
    zoomAt(scale, w / 2, h / 2, animate);
  };

  const resetView = (animate = true) =>
    applyView({ s: MIN_ZOOM, x: 0, y: 0 }, animate);

  /** Centre the stage on a point of the image given as fractions (0–1). */
  const centreOn = (fx: number, fy: number, animate = false) => {
    const { w, h } = stageSizeRef.current;
    const { ox, oy, iw, ih } = fittedRect();
    const { s } = viewRef.current;
    applyView(
      { s, x: w / 2 - (ox + fx * iw) * s, y: h / 2 - (oy + fy * ih) * s },
      animate,
    );
  };

  const stagePoint = (clientX: number, clientY: number) => {
    const rect = stageRef.current!.getBoundingClientRect();
    return { px: clientX - rect.left, py: clientY - rect.top };
  };

  // ── Lifecycle ─────────────────────────────────────────────────────────────

  // Open as a modal and lock page scrolling while open.
  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) dialog.showModal();
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, []);

  // Track the stage size; re-clamp the view when it changes.
  useLayoutEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const measure = () => {
      stageSizeRef.current = { w: stage.clientWidth, h: stage.clientHeight };
      applyView(viewRef.current);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(stage);
    return () => observer.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- applyView only uses refs and setters
  }, []);

  // Wheel / trackpad-pinch zoom. Native listener: React's onWheel is passive,
  // so it could not stop the page from scrolling.
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const handleWheel = (event: WheelEvent) => {
      event.preventDefault();
      let delta = event.deltaY;
      if (event.deltaMode === 1)
        delta *= 16; // lines
      else if (event.deltaMode === 2) delta *= stage.clientHeight; // pages
      // Trackpad pinch arrives as ctrl + wheel with small deltas
      const intensity = event.ctrlKey ? 0.01 : 0.0015;
      const { px, py } = stagePoint(event.clientX, event.clientY);
      zoomAt(viewRef.current.s * Math.exp(-delta * intensity), px, py);
    };
    stage.addEventListener("wheel", handleWheel, { passive: false });
    return () => stage.removeEventListener("wheel", handleWheel);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- handlers only use refs and setters
  }, []);

  // A new image starts at 100%; if arrows were used on a thumbnail, focus
  // follows the selection (no focus ring left on the old thumbnail).
  useEffect(() => {
    naturalSizeRef.current = null;
    queueMicrotask(() => resetView(false));
    if (focusThumbRef.current) {
      focusThumbRef.current = false;
      thumbListRef.current
        ?.querySelectorAll("button")
        [index]?.focus({ preventScroll: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- resetView only uses refs and setters
  }, [index]);

  const handleImageLoad = (event: React.SyntheticEvent<HTMLImageElement>) => {
    const img = event.currentTarget;
    if (!img.naturalWidth || !img.naturalHeight) return;
    naturalSizeRef.current = { w: img.naturalWidth, h: img.naturalHeight };
    setImageAspect(img.naturalWidth / img.naturalHeight);
    applyView(viewRef.current);
  };

  // ── Pointer: drag to pan, pinch to zoom, tap to toggle, swipe to change image

  const handlePointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    const stage = stageRef.current!;
    stage.setPointerCapture(event.pointerId);
    const pointers = pointersRef.current;
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    const view = viewRef.current;

    if (pointers.size === 1) {
      gestureRef.current = {
        startX: event.clientX,
        startY: event.clientY,
        viewX: view.x,
        viewY: view.y,
        moved: false,
      };
    } else if (pointers.size === 2) {
      const [a, b] = Array.from(pointers.values());
      gestureRef.current = {
        startX: 0,
        startY: 0,
        viewX: view.x,
        viewY: view.y,
        moved: true, // a pinch is never a tap
        pinchDistance: Math.hypot(a.x - b.x, a.y - b.y),
        pinchScale: view.s,
      };
    }
  };

  const handlePointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    const pointers = pointersRef.current;
    const gesture = gestureRef.current;
    if (!pointers.has(event.pointerId) || !gesture) return;
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });

    if (pointers.size >= 2 && gesture.pinchDistance && gesture.pinchScale) {
      const [a, b] = Array.from(pointers.values());
      const { px, py } = stagePoint((a.x + b.x) / 2, (a.y + b.y) / 2);
      zoomAt(
        gesture.pinchScale *
          (Math.hypot(a.x - b.x, a.y - b.y) / gesture.pinchDistance),
        px,
        py,
      );
      return;
    }

    const dx = event.clientX - gesture.startX;
    const dy = event.clientY - gesture.startY;
    if (!gesture.moved && Math.abs(dx) + Math.abs(dy) > DRAG_THRESHOLD_PX)
      gesture.moved = true;
    if (gesture.moved && viewRef.current.s > MIN_ZOOM) {
      setDragging(true);
      applyView({
        s: viewRef.current.s,
        x: gesture.viewX + dx,
        y: gesture.viewY + dy,
      });
    }
  };

  const handlePointerEnd = (event: React.PointerEvent<HTMLDivElement>) => {
    const stage = stageRef.current;
    const pointers = pointersRef.current;
    const gesture = gestureRef.current;
    if (!pointers.has(event.pointerId)) return;
    pointers.delete(event.pointerId);
    if (stage?.hasPointerCapture(event.pointerId))
      stage.releasePointerCapture(event.pointerId);

    if (pointers.size === 1) {
      // Pinch ended with one finger still down: continue as a pan from here.
      const [rest] = Array.from(pointers.values());
      const view = viewRef.current;
      gestureRef.current = {
        startX: rest.x,
        startY: rest.y,
        viewX: view.x,
        viewY: view.y,
        moved: true,
      };
      return;
    }
    if (pointers.size > 0 || !gesture) return;

    gestureRef.current = null;
    setDragging(false);
    if (event.type !== "pointerup") return;

    const dx = event.clientX - gesture.startX;
    const dy = event.clientY - gesture.startY;
    const atFit = viewRef.current.s <= MIN_ZOOM + 0.001;

    if (!gesture.moved) {
      // Tap / click: toggle between fit and zoomed in on that point.
      if (atFit) {
        const { px, py } = stagePoint(event.clientX, event.clientY);
        zoomAt(CLICK_ZOOM, px, py, true);
      } else {
        resetView(true);
      }
    } else if (
      atFit &&
      hasMany &&
      Math.abs(dx) > SWIPE_PX &&
      Math.abs(dx) > Math.abs(dy)
    ) {
      onIndexChange(index + (dx < 0 ? 1 : -1)); // swipe
    }
  };

  // ── Mini-map: click or drag to move the visible area

  const moveFromMinimap = (event: React.PointerEvent<HTMLDivElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const fx = Math.min(
      1,
      Math.max(0, (event.clientX - rect.left) / rect.width),
    );
    const fy = Math.min(
      1,
      Math.max(0, (event.clientY - rect.top) / rect.height),
    );
    centreOn(fx, fy);
  };

  // ── Keyboard

  const close = () => dialogRef.current?.close(); // fires onClose via the native close event

  const handleKeyDown = (event: React.KeyboardEvent<HTMLDialogElement>) => {
    const target = event.target as HTMLElement;
    if (target instanceof HTMLInputElement) return; // the zoom slider handles its own keys

    const arrows: Record<string, [number, number]> = {
      ArrowLeft: [1, 0],
      ArrowRight: [-1, 0],
      ArrowUp: [0, 1],
      ArrowDown: [0, -1],
    };

    if (event.key in arrows && viewRef.current.s > MIN_ZOOM) {
      // Zoomed in: arrows move around the image
      event.preventDefault();
      const [dx, dy] = arrows[event.key];
      const view = viewRef.current;
      applyView(
        { s: view.s, x: view.x + dx * KEY_PAN_PX, y: view.y + dy * KEY_PAN_PX },
        true,
      );
    } else if (
      hasMany &&
      (event.key === "ArrowLeft" || event.key === "ArrowRight")
    ) {
      event.preventDefault();
      focusThumbRef.current =
        thumbListRef.current?.contains(document.activeElement) ?? false;
      onIndexChange(index + (event.key === "ArrowLeft" ? -1 : 1));
    } else if (event.key === "+" || event.key === "=") {
      event.preventDefault();
      zoomAtCentre(viewRef.current.s * BUTTON_FACTOR);
    } else if (event.key === "-") {
      event.preventDefault();
      zoomAtCentre(viewRef.current.s / BUTTON_FACTOR);
    } else if (event.key === "0") {
      event.preventDefault();
      resetView(true);
    }
  };

  const percent = Math.round(zoom * 100);
  const stageClass = [
    "pdp-viewer__stage",
    isZoomed && "is-zoomed",
    dragging && "is-dragging",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <dialog
      ref={dialogRef}
      className="pdp-viewer"
      aria-label={`${productName} — image viewer`}
      onClose={onClose}
      onKeyDown={handleKeyDown}
    >
      <div className="pdp-viewer__bar">
        <p aria-live="polite" className="text-sm font-medium">
          {hasMany ? `Image ${index + 1} of ${total}` : productName}
        </p>
        <button
          type="button"
          className="pdp-viewer__btn"
          onClick={close}
          aria-label="Close image viewer"
        >
          <span aria-hidden="true">✕</span>
        </button>
      </div>

      <div className="pdp-viewer__body">
        <div
          ref={stageRef}
          className={stageClass}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerEnd}
          onPointerCancel={handlePointerEnd}
        >
          <div ref={layerRef} className="pdp-viewer__layer">
            <Image
              key={images[index]}
              src={images[index]}
              unoptimized={isUnoptimizedImage(images[index])}
              alt={
                hasMany
                  ? `${productName} — image ${index + 1} of ${total}`
                  : productName
              }
              fill
              // Ask for a sharper file once zoomed in
              sizes={zoom > 1.5 ? "300vw" : "100vw"}
              draggable={false}
              onLoad={handleImageLoad}
              style={{ objectFit: "contain" }}
            />
          </div>
        </div>

        <p key={index} className="pdp-viewer__hint" aria-hidden="true">
          Scroll or pinch to zoom · drag to move · click to{" "}
          {isZoomed ? "fit" : "zoom in"}
        </p>

        {hasMany && (
          <>
            <button
              type="button"
              className="gallery-arrow"
              style={{ left: "var(--space-4)" }}
              aria-label="Previous image"
              onClick={() => onIndexChange(index - 1)}
            >
              <span aria-hidden="true">‹</span>
            </button>
            <button
              type="button"
              className="gallery-arrow"
              style={{ right: "var(--space-4)" }}
              aria-label="Next image"
              onClick={() => onIndexChange(index + 1)}
            >
              <span aria-hidden="true">›</span>
            </button>
          </>
        )}

        {/* Mini-map: shows (and moves) the visible part of the image while zoomed */}
        <div
          className={
            isZoomed ? "pdp-viewer__minimap is-visible" : "pdp-viewer__minimap"
          }
          style={{ aspectRatio: String(imageAspect) }}
          aria-hidden="true"
          onPointerDown={(event) => {
            minimapDragRef.current = true;
            event.currentTarget.setPointerCapture(event.pointerId);
            moveFromMinimap(event);
          }}
          onPointerMove={(event) =>
            minimapDragRef.current && moveFromMinimap(event)
          }
          onPointerUp={() => (minimapDragRef.current = false)}
          onPointerCancel={() => (minimapDragRef.current = false)}
        >
          <Image
            src={images[index]}
            unoptimized={isUnoptimizedImage(images[index])}
            alt=""
            fill
            sizes="160px"
            draggable={false}
            style={{ objectFit: "cover" }}
          />
          <span ref={minimapViewRef} className="pdp-viewer__minimap-view" />
        </div>

        {/* Zoom toolbar */}
        <div className="pdp-viewer__toolbar" role="group" aria-label="Zoom">
          <button
            type="button"
            className="pdp-viewer__tool"
            onClick={() => zoomAtCentre(viewRef.current.s / BUTTON_FACTOR)}
            disabled={!isZoomed}
            aria-label="Zoom out"
          >
            <span aria-hidden="true">−</span>
          </button>
          <input
            type="range"
            className="pdp-viewer__slider"
            min={MIN_ZOOM * 100}
            max={MAX_ZOOM * 100}
            step={10}
            value={percent}
            onChange={(event) =>
              zoomAtCentre(Number(event.target.value) / 100, false)
            }
            aria-label="Zoom level"
            aria-valuetext={`${percent}%`}
          />
          <button
            type="button"
            className="pdp-viewer__tool"
            onClick={() => zoomAtCentre(viewRef.current.s * BUTTON_FACTOR)}
            disabled={zoom >= MAX_ZOOM}
            aria-label="Zoom in"
          >
            <span aria-hidden="true">+</span>
          </button>
          <button
            type="button"
            className="pdp-viewer__tool pdp-viewer__tool--label"
            onClick={() => resetView(true)}
            disabled={!isZoomed}
            aria-label={`Zoom ${percent}%. Fit image to screen`}
            title="Fit to screen (0)"
          >
            {percent}%
          </button>
        </div>
      </div>

      {hasMany && (
        <ul
          ref={thumbListRef}
          className="pdp-viewer__thumbs"
          aria-label="Product image thumbnails"
        >
          {images.map((src, i) => (
            <li key={src}>
              <button
                type="button"
                className="gallery-thumb"
                aria-label={`Show image ${i + 1} of ${total}`}
                aria-pressed={i === index}
                tabIndex={i === index ? 0 : -1}
                onClick={() => onIndexChange(i)}
              >
                <Image
                  src={src}
                  unoptimized={isUnoptimizedImage(src)}
                  alt=""
                  fill
                  sizes="64px"
                  style={{ objectFit: "cover" }}
                />
              </button>
            </li>
          ))}
        </ul>
      )}
    </dialog>
  );
}
