const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");

/** Address of a file from `public/`, wherever the site is hosted (Lovable, or a folder on GitHub Pages). */
export const asset = (path: string) => BASE + path;
