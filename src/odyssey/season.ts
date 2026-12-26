/**
 * The festive days, by the visitor's own calendar. Everything made for them stays in the project and comes
 * back by itself every year:
 *   Christmas, December 18 to 25: snow that lies on the title, a Christmas tree, a stamp.
 *   New Year, December 26 to January 6: fireworks that write in the sky, a stamp.
 * To look at one out of season, add #season-christmas, #season-newyear or #season-none to the address.
 */
const now = new Date();
const [month, day] = [now.getMonth(), now.getDate()];
const asked = /season-(christmas|newyear|none)/.exec(typeof window === "undefined" ? "" : window.location.hash)?.[1];
export const CHRISTMAS = asked ? asked === "christmas" : month === 11 && day >= 18 && day <= 25;
export const NEW_YEAR = asked ? asked === "newyear" : (month === 11 && day >= 26) || (month === 0 && day <= 6);
/** The extra stamp for letters. */
export const GREETING = CHRISTMAS ? "merry christmas" : NEW_YEAR ? "happy new year" : null;
