/** The festive days, by the visitor's own calendar. They come and go by themselves every year. */
const now = new Date();
const [month, day] = [now.getMonth(), now.getDate()];
export const FESTIVE = (month === 11 && day >= 18) || (month === 0 && day <= 6);
/** The extra stamp for letters. */
export const GREETING = !FESTIVE ? null : month === 11 && day <= 26 ? "merry christmas" : "happy new year";
