/** Classes of the buttons: 44 px on a phone, smaller with a mouse. */
const base =
  "inline-flex h-11 cursor-pointer items-center justify-center rounded-md px-4 text-sm font-semibold disabled:cursor-default disabled:opacity-60 sm:h-8";

export const primaryButton = `${base} bg-primary`;
export const greyButton = `${base} bg-button border`;
export const dangerButton = `${base} bg-button text-danger border`;
/** 16 px text on a phone: a smaller one makes iOS zoom on the field. */
export const textField =
  "bg-page h-11 w-full min-w-0 rounded-md border px-3 text-base focus-visible:outline-accent focus-visible:outline-2 focus-visible:-outline-offset-1 sm:h-8 sm:text-sm";
