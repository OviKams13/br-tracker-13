"use client";

/**
 * The squares, with their month and day names. One square at a time is in the
 * tab order; the arrow keys move between them.
 */
import {
  type KeyboardEvent,
  useEffect,
  useLayoutEffect,
  useOptimistic,
  useRef,
  useState,
  useTransition,
} from "react";
import { showDay } from "@/components/activity/day-history";
import { useNavigate } from "@/components/offline/use-navigate";
import { addDays } from "@/lib/dates";
import { monthLabels, squareText, weekColumns, WEEKS } from "@/lib/graph";
import { type Level, level } from "@/lib/levels";
import { overviewHref, type OverviewQuery } from "@/lib/overview-url";
import type { GraphDay } from "@/lib/stats";

/** Level 0 is an empty square: `surface`. */
export function levelColor(value: Level): string {
  return value ? `var(--color-level-${value})` : "var(--color-surface)";
}

/** Days to move for each key: a column is a week. */
const MOVES: Record<string, number> = {
  ArrowLeft: -7,
  ArrowRight: 7,
  ArrowUp: -1,
  ArrowDown: 1,
};
const DAY_NAMES = ["", "Mon", "", "Wed", "", "Fri", ""];
const MARGIN = 8;

type Tip = { day: string; x: number; top: number };

export function Squares({
  days,
  query,
}: {
  days: GraphDay[];
  /** The address now, with the day open if there is one */
  query: OverviewQuery;
}) {
  const router = useNavigate();
  // The outline shows at once; the detail of the day follows.
  const [selected, select] = useOptimistic(query.day);
  const [opening, startTransition] = useTransition();
  const opened = useRef(query.day);
  const [focusDay, setFocusDay] = useState<string>();
  const [tip, setTip] = useState<Tip>();
  const grid = useRef<HTMLDivElement>(null);
  const bubble = useRef<HTMLDivElement>(null);

  const columns = weekColumns(days);
  const first = days[0].day;
  const last = days[days.length - 1].day;
  // The square in the tab order: the last one used, or the most recent.
  const tabDay =
    focusDay && focusDay >= first && focusDay <= last ? focusDay : last;
  const tipDay = tip && days.find((d) => d.day === tip.day);

  const show = (day: string, square: Element) => {
    const box = square.getBoundingClientRect();
    setTip({ day, x: box.left + box.width / 2, top: box.top });
  };
  const hide = () => setTip(undefined);

  // Centred above the square, but never out of the screen.
  useLayoutEffect(() => {
    const element = bubble.current;
    if (!element || !tip) return;
    const width = element.offsetWidth;
    const room = document.documentElement.clientWidth - width - MARGIN;
    element.style.left = `${Math.max(MARGIN, Math.min(tip.x - width / 2, room))}px`;
  });

  // The position is taken once: any scroll would leave the tooltip behind.
  useEffect(() => {
    window.addEventListener("scroll", hide, true);
    return () => window.removeEventListener("scroll", hide, true);
  }, []);

  // "Close" gives the focus back to the square it came from.
  useEffect(() => {
    if (opened.current && !query.day) {
      grid.current
        ?.querySelector<HTMLElement>(`[data-day="${opened.current}"]`)
        ?.focus({ preventScroll: true });
    }
    opened.current = query.day;
  }, [query.day]);

  const open = (day: string) => {
    hide();
    startTransition(() => {
      select(day);
      showDay(router, overviewHref({ ...query, day }), Boolean(query.day));
    });
  };

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === "Escape") return hide();
    let target: string;
    if (event.key === "Home") target = first;
    else if (event.key === "End") target = last;
    else if (event.key in MOVES) target = addDays(tabDay, MOVES[event.key]);
    else return;
    event.preventDefault();
    grid.current?.querySelector<HTMLElement>(`[data-day="${target}"]`)?.focus();
  };

  return (
    <div
      className="graph flex text-xs"
      style={{ "--weeks": Math.max(columns.length, WEEKS) } as object}
    >
      <div aria-hidden="true" className="w-7 shrink-0 pt-0.5">
        <div className="h-4" />
        <div className="grid auto-rows-(--square) gap-(--gap)">
          {DAY_NAMES.map((name, row) => (
            <span key={row} className="flex items-center leading-none">
              {name}
            </span>
          ))}
        </div>
      </div>

      {/* Right to left outside, so that a phone opens on the last weeks. */}
      <div dir="rtl" className="min-w-0 flex-1 overflow-x-auto">
        <div dir="ltr" className="mr-auto w-max p-0.5">
          <div aria-hidden="true" className="relative h-4">
            {monthLabels(columns).map(({ column, label }) => (
              <span
                key={column}
                className="absolute top-0 leading-none"
                style={{ left: `calc(var(--pitch) * ${column})` }}
              >
                {label}
              </span>
            ))}
          </div>
          <div
            ref={grid}
            role="group"
            aria-label="Days. Use the arrow keys to move."
            className="grid auto-cols-(--square) grid-flow-col grid-rows-[repeat(7,var(--square))] gap-(--gap)"
            onKeyDown={onKeyDown}
            onPointerLeave={hide}
          >
            {columns.flatMap((week, column) =>
              week.map((cell, row) =>
                cell ? (
                  <button
                    key={cell.day}
                    type="button"
                    data-day={cell.day}
                    aria-label={squareText(cell)}
                    aria-pressed={cell.day === selected}
                    onClick={() => open(cell.day)}
                    tabIndex={cell.day === tabDay ? 0 : -1}
                    className="focus-visible:outline-text aria-pressed:outline-text cursor-pointer rounded-[3px] border border-white/5 focus-visible:outline-2 aria-pressed:outline-2"
                    style={{
                      backgroundColor: levelColor(level(cell.done, cell.total)),
                    }}
                    onPointerEnter={(e) => show(cell.day, e.currentTarget)}
                    onFocus={(e) => {
                      setFocusDay(cell.day);
                      // Not for the focus given back after a tap.
                      if (e.currentTarget.matches(":focus-visible")) {
                        show(cell.day, e.currentTarget);
                      }
                    }}
                    onBlur={hide}
                  />
                ) : (
                  <span key={`${column}-${row}`} />
                ),
              ),
            )}
          </div>
        </div>
      </div>

      {/* Until the day is on screen: the database takes a moment. */}
      <p
        role="status"
        className="pointer-events-none fixed inset-x-0 bottom-4 z-50 flex justify-center"
      >
        {opening && (
          <span className="bg-border flex items-center gap-2 rounded-md px-3 py-2">
            <span
              aria-hidden="true"
              className="border-muted border-t-text size-3.5 animate-spin rounded-full border-2"
            />
            Loading…
          </span>
        )}
      </p>

      {tip && tipDay && (
        <div
          ref={bubble}
          aria-hidden="true"
          className="bg-border pointer-events-none fixed z-50 -translate-y-full rounded-md px-3 py-2 whitespace-nowrap"
          style={{ top: tip.top - 6 }}
        >
          {squareText(tipDay)}
        </div>
      )}
    </div>
  );
}
