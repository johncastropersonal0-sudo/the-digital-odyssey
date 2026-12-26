/**
 * The one line that belongs to the visitor. What they write goes straight into the picture of the page
 * and burns with it. It is never stored, never sent, and gone as soon as it has burned.
 */
export const visitor = {
  /** Place on the screen, in percent; size of a small letter, in percent of the height. */
  x: 0,
  y: 0,
  size: 1,
  wide: 30,
  show: false,
  /** Something was written. Only that is known afterwards, never what it was. */
  given: false,
  send: (_text: string) => {},
};
