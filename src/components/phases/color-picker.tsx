/** The dot of a session, and the 9 colours it opens (E-17). */
import { PICKER_COLORS, sessionColor } from "@/lib/session-colors";

export function ColorDotButton({
  color,
  label,
  open,
  onClick,
}: {
  color: number;
  /** The name of the session */
  label: string;
  open: boolean;
  onClick: (button: HTMLButtonElement) => void;
}) {
  const { name, hex } = sessionColor(color);
  return (
    <button
      type="button"
      aria-label={`Colour of ${label}: ${name}`}
      aria-expanded={open}
      title={name}
      onClick={(event) => onClick(event.currentTarget)}
      className="hover:bg-button focus-visible:outline-accent focus-visible:outline-2 focus-visible:outline-offset-1 -mr-2 -ml-3 flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-md sm:-ml-2.5 sm:size-8"
    >
      <span
        aria-hidden="true"
        className="size-2.5 rounded-full"
        style={{ backgroundColor: hex }}
      />
    </button>
  );
}

export function Swatches({
  color,
  label,
  autoFocus,
  onPick,
}: {
  color: number;
  label: string;
  /** Puts the focus on the current colour */
  autoFocus?: boolean;
  onPick: (color: number) => void;
}) {
  return (
    <div
      role="group"
      aria-label={`Colours for ${label}`}
      className="flex flex-wrap gap-1"
    >
      {PICKER_COLORS.map((value, index) => {
        const { name, hex } = sessionColor(value);
        const current = value === color;
        return (
          <button
            key={value}
            type="button"
            aria-label={name}
            aria-pressed={current}
            title={name}
            // Grey is not offered: the first colour takes the focus then.
            autoFocus={
              autoFocus &&
              (current ||
                (index === 0 &&
                  !(PICKER_COLORS as readonly number[]).includes(color)))
            }
            onClick={() => onPick(value)}
            className="hover:bg-button focus-visible:outline-accent focus-visible:outline-2 focus-visible:outline-offset-1 aria-pressed:border-text flex size-11 cursor-pointer items-center justify-center rounded-md border border-transparent sm:size-8"
          >
            <span
              aria-hidden="true"
              className="size-5 rounded-full sm:size-4"
              style={{ backgroundColor: hex }}
            />
          </button>
        );
      })}
    </div>
  );
}
