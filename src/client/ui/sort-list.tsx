import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { moved } from '@/shared/workout';
import { GripIcon } from './icons';

export type Row = { top: number; height: number };

/** Where a row lands: it takes a place once its edge is past the middle of the row there. */
export function placeFor(rows: readonly Row[], from: number, shift: number): number {
  const { top, height } = rows[from]!;
  const middle = (row: Row) => row.top + row.height / 2;
  const up = rows.filter((row, index) => index < from && top + shift < middle(row)).length;
  const down = rows.filter((row, index) => index > from && top + height + shift > middle(row)).length;
  return from - up + down;
}

/** Past the ends of the list a row only follows a fifth of the way. */
export function heldBack(rows: readonly Row[], from: number, shift: number): number {
  const { top, height } = rows[from]!;
  const least = rows[0]!.top - top;
  const last = rows.at(-1)!;
  const most = last.top + last.height - top - height;
  if (shift < least) return least + (shift - least) / 5;
  return shift > most ? most + (shift - most) / 5 : shift;
}

/** How close to the top or bottom of the screen the page starts to scroll along. */
const EDGE = { top: 96, bottom: 150 };
const SETTLE_MS = 180;

/** Pixels to scroll for each frame. Faster the closer to the edge. */
export function scrollStep(y: number, height: number): number {
  if (y < EDGE.top) return -Math.ceil((EDGE.top - y) / 8);
  return y > height - EDGE.bottom ? Math.ceil((y - height + EDGE.bottom) / 8) : 0;
}

type Item = { id: string; name: string; content: ReactNode };
type Props = { items: readonly Item[]; onMove: (id: string, to: number) => Promise<void> };

/** A list whose rows can be dragged by their grip, or moved with the arrow keys on it. */
export function SortList({ items, onMove }: Props) {
  const list = useRef<HTMLUListElement>(null);
  /** Ends the drag that is on, right away. */
  const finish = useRef<(() => void) | null>(null);
  /** The new order, shown until the phone has stored it. */
  const [order, setOrder] = useState<string[] | null>(null);
  const rounds = useRef(0);
  const [said, setSaid] = useState('');
  const [problem, setProblem] = useState(false);
  const known = new Map(items.map((item) => [item.id, item]));
  const shown = order && order.length === items.length && order.every((id) => known.has(id)) ? order.map((id) => known.get(id)!) : items;

  useEffect(() => () => finish.current?.(), []);

  function commit(from: number, to: number) {
    const item = shown[from]!;
    flushSync(() => {
      setOrder(moved(shown, from, to).map(({ id }) => id));
      setSaid(`${item.name}, ${to + 1} of ${shown.length}`);
    });
    const round = (rounds.current += 1);
    onMove(item.id, to)
      .then(() => setProblem(false), () => setProblem(true))
      // A later move has its own order to show.
      .finally(() => round === rounds.current && setOrder(null));
  }

  function take(event: PointerEvent<HTMLButtonElement>, from: number) {
    if (event.button !== 0 || !list.current) return;
    finish.current?.();
    const grip = event.currentTarget;
    const parent = list.current;
    const elements = [...parent.children] as HTMLElement[];
    const rows = elements.map((element): Row => ({ top: element.offsetTop, height: element.offsetHeight }));
    const held = elements[from]!;
    const { pointerId } = event;
    const startY = event.clientY + window.scrollY;
    let y = event.clientY;
    let to = from;
    let frame = 0;

    // Written straight to the rows: React would be too slow for every move of a finger.
    const place = () => {
      const shift = y + window.scrollY - startY;
      held.style.transform = `translateY(${heldBack(rows, from, shift)}px)`;
      to = placeFor(rows, from, shift);
      elements.forEach((element, index) => {
        if (index === from) return;
        const step = index > from && index <= to ? -1 : index < from && index >= to ? 1 : 0;
        element.style.transform = step ? `translateY(${step * rows[from]!.height}px)` : '';
      });
    };
    const scroll = () => {
      const step = scrollStep(y, window.innerHeight);
      if (step) {
        window.scrollBy(0, step);
        place();
      }
      frame = requestAnimationFrame(scroll);
    };
    const follow = (next: globalThis.PointerEvent) => {
      if (next.pointerId !== pointerId) return;
      y = next.clientY;
      place();
    };
    const letGo = (next: globalThis.PointerEvent) => {
      if (next.pointerId !== pointerId) return;
      stopFollowing();
      if (next.type === 'pointercancel') {
        y = startY - window.scrollY;
        place();
      }
      // The row glides into its gap before the list itself changes.
      const between = rows.slice(Math.min(from, to), Math.max(from, to) + 1).reduce((sum, row) => sum + row.height, 0) - rows[from]!.height;
      held.dataset.held = 'settling';
      held.style.transform = `translateY(${to > from ? between : -between}px)`;
      const timer = setTimeout(() => finish.current?.(), SETTLE_MS);
      finish.current = () => {
        clearTimeout(timer);
        clear();
        if (to !== from) commit(from, to);
      };
    };
    const stopFollowing = () => {
      cancelAnimationFrame(frame);
      grip.removeEventListener('pointermove', follow);
      grip.removeEventListener('pointerup', letGo);
      grip.removeEventListener('pointercancel', letGo);
    };
    const clear = () => {
      finish.current = null;
      stopFollowing();
      delete parent.dataset.moving;
      delete held.dataset.held;
      for (const element of elements) element.style.transform = '';
    };

    grip.setPointerCapture?.(pointerId);
    grip.addEventListener('pointermove', follow);
    grip.addEventListener('pointerup', letGo);
    grip.addEventListener('pointercancel', letGo);
    parent.dataset.moving = '';
    held.dataset.held = 'finger';
    finish.current = clear;
    frame = requestAnimationFrame(scroll);
  }

  function step(event: KeyboardEvent<HTMLButtonElement>, from: number) {
    const to = from + ({ ArrowUp: -1, ArrowDown: 1 }[event.key] ?? 0);
    if (to === from || to < 0 || to >= shown.length) return;
    event.preventDefault();
    const grip = event.currentTarget;
    commit(from, to);
    grip.focus();
  }

  return (
    <>
      <ul ref={list} className="sort-list">
        {shown.map(({ id, name, content }, index) => (
          <li key={id}>
            <button type="button" className="grip" aria-label={`Move ${name}`} onPointerDown={(event) => take(event, index)} onKeyDown={(event) => step(event, index)}>
              <GripIcon size={22} />
            </button>
            {content}
          </li>
        ))}
      </ul>
      {problem && (
        <p role="alert" className="note warn">
          This phone could not store the new order. Try again.
        </p>
      )}
      <p aria-live="polite" className="only-heard">
        {said}
      </p>
    </>
  );
}
