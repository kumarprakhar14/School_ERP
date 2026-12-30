import { useState, useLayoutEffect } from 'react';

/**
 * Computes fixed-position coordinates for a portal-rendered popover anchored
 * to a trigger element. The popover escapes overflow-hidden ancestors (like
 * ModalShell's scroll panel) and flips above the trigger when there isn't
 * enough room below.
 *
 * @param {Boolean} isOpen - Whether the popover is currently rendered.
 * @param {React.RefObject} anchorRef - Ref to the trigger element.
 * @param {Object} [options]
 * @param {Number} [options.gap=6] - Vertical gap (px) between trigger and popover.
 * @param {Number} [options.minWidth] - Minimum popover width (px).
 * @param {Number} [options.minHeight=200] - Minimum usable space before flipping up.
 * @returns {{ left: Number, top: Number, width: Number, maxHeight: Number, flipUp: Boolean } | null}
 */
export default function usePopoverPosition(isOpen, anchorRef, { gap = 6, minWidth = 0, minHeight = 200 } = {}) {
  const [coords, setCoords] = useState(null);

  useLayoutEffect(() => {
    if (!isOpen) {
      setCoords(null);
      return undefined;
    }

    const update = () => {
      const el = anchorRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const viewportW = document.documentElement.clientWidth;
      const viewportH = document.documentElement.clientHeight;
      const margin = 8;

      const width = Math.max(rect.width, minWidth);
      // Clamp horizontally so the popover never leaves the viewport.
      const left = Math.max(margin, Math.min(rect.left, viewportW - width - margin));

      const spaceBelow = viewportH - rect.bottom - gap - margin;
      const spaceAbove = rect.top - gap - margin;
      const flipUp = spaceBelow < minHeight && spaceAbove > spaceBelow;
      const available = Math.max(minHeight, flipUp ? spaceAbove : spaceBelow);
      const top = flipUp ? Math.max(margin, rect.top - gap - available) : rect.bottom + gap;

      setCoords({ left, top, width, maxHeight: available, flipUp });
    };

    update();
    // Capture-phase scroll listener also catches scrolls of inner containers
    // (e.g. #app-scroll-container and modal bodies).
    window.addEventListener('scroll', update, true);
    window.addEventListener('resize', update);
    return () => {
      window.removeEventListener('scroll', update, true);
      window.removeEventListener('resize', update);
    };
  }, [isOpen, anchorRef, gap, minWidth, minHeight]);

  return coords;
}