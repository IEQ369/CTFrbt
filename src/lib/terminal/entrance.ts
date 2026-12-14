/**
 * How a view comes in: it grows out of whatever opened it, a card under the
 * mouse or the line typed in the console. Everything runs once and stops.
 */
export type Entrance = {
  /** Where the click was; without it, the view comes out of its command. */
  origin: DOMRect | null;
  /** Coming back to the terminal shows the view already assembled. */
  played: boolean;
  /** Reduced to one line; kept here to survive hiding the terminal. */
  folded: boolean;
};

const CLICK_LASTS_MS = 5000;
let clicked: { rect: DOMRect; at: number } | null = null;

/** Call it right before running the command that a click stands for. */
export function rememberOrigin(element: Element) {
  clicked = { rect: element.getBoundingClientRect(), at: Date.now() };
}

/** The command was typed: an earlier click has nothing to do with it. */
export function forgetOrigin() {
  clicked = null;
}

export function newEntrance(): Entrance {
  const recent = clicked && Date.now() - clicked.at < CLICK_LASTS_MS;
  const origin = recent ? clicked!.rect : null;
  clicked = null;
  return { origin, played: false, folded: false };
}

const openViews = new Set<() => void>();

/** Registers how to fold an open view. Returns the way to unregister it. */
export function onFoldViews(fold: () => void): () => void {
  openViews.add(fold);
  return () => openViews.delete(fold);
}

/**
 * Folds what was open before showing something new. Run it right before adding
 * the new view, so the terminal measures the final heights when it scrolls.
 */
export function foldViews() {
  for (const fold of openViews) fold();
}

export function prefersStill(): boolean {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

const EASE = "cubic-bezier(.2,.7,.2,1)";

/** The echoed command above a view, inside the terminal history. */
function commandLine(view: Element): Element | null {
  let node: Element | null = view;
  while (node && !node.previousElementSibling) node = node.parentElement;
  return node?.previousElementSibling ?? null;
}

export const GROW_MS = 230;

/** The pieces of an entrance. `cancel` leaves everything in its final state. */
export function createEntrance(color: string) {
  const animations: Animation[] = [];
  const extras: Element[] = [];
  let frame = 0;

  const animate = (
    element: Element,
    frames: Keyframe[],
    duration: number,
    delay: number,
  ) => {
    const animation = element.animate(frames, {
      duration,
      delay,
      easing: EASE,
      fill: "backwards",
    });
    animations.push(animation);
    return animation;
  };

  return {
    /** An outline travels from the origin and becomes `target`'s frame. */
    grow(target: HTMLElement, entrance: Entrance) {
      const from =
        entrance.origin ?? commandLine(target)?.getBoundingClientRect();
      if (!from) return;
      const ghost = document.createElement("div");
      ghost.style.cssText = `position:fixed;left:0;top:0;z-index:9999;pointer-events:none;border:2px solid ${color};`;
      document.body.append(ghost);
      extras.push(ghost);
      animate(
        target,
        [{ borderColor: "transparent" }, { borderColor: "transparent" }],
        GROW_MS,
        0,
      );
      let start: number | null = null;
      const step = (now: number) => {
        start ??= now;
        const t = Math.min(1, (now - start) / GROW_MS);
        const eased = 1 - (1 - t) ** 3;
        // Read every frame: the terminal is still scrolling to the view.
        const to = target.getBoundingClientRect();
        const mix = (a: number, b: number) => a + (b - a) * eased;
        ghost.style.transform = `translate(${mix(from.left, to.left)}px, ${mix(from.top, to.top)}px)`;
        ghost.style.width = `${mix(from.width, to.width)}px`;
        ghost.style.height = `${mix(from.height, to.height)}px`;
        if (t < 1) frame = requestAnimationFrame(step);
        else ghost.remove();
      };
      step(performance.now());
    },

    /** Moves an element into place. */
    enter(element: Element, delay: number, from: Keyframe, duration = 160) {
      animate(element, [{ opacity: 0, ...from }, {}], duration, delay);
    },

    /** A block of color covers the element, turns black and uncovers it. */
    reveal(element: HTMLElement, delay: number) {
      const cover = document.createElement("span");
      cover.setAttribute("aria-hidden", "true");
      cover.style.cssText =
        "position:absolute;inset:0;z-index:2;pointer-events:none;animation:none;";
      element.append(cover);
      extras.push(cover);
      animate(element, [{ opacity: 0 }, { opacity: 0 }], delay, 0);
      for (const child of element.children) {
        if (child !== cover)
          animate(child, [{ opacity: 0 }, { opacity: 0 }], delay + 190, 0);
      }
      animate(
        cover,
        [
          { clipPath: "inset(0 100% 0 0)", background: color },
          { clipPath: "inset(0)", background: color, offset: 0.4 },
          { clipPath: "inset(0)", background: "#000", offset: 0.6 },
          { clipPath: "inset(0 0 0 100%)", background: "#000" },
        ],
        340,
        delay,
      ).finished.then(
        () => cover.remove(),
        () => {},
      );
    },

    cancel() {
      cancelAnimationFrame(frame);
      for (const animation of animations) animation.cancel();
      for (const extra of extras) extra.remove();
    },
  };
}
