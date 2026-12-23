/** One doubt on the page: its number, where its line starts (in lines of the page), its size and its slant. */
export type Spot = [n: number, x: number, y: number, size: number, turn: number];

/** Worked out once so that the page is full and no word covers another. For a wide screen (32 by 18 lines). */
// prettier-ignore
export const WIDE: Spot[] = [
  [0, 0.5, 9.2, 0.771, -0.03],
  [1, 20.61, 12.57, 0.863, 0.02],
  [3, 1.03, 3.36, 0.753, 0.001],
  [6, 9.4, 16.84, 0.853, -0.02],
  [7, 7.48, 12.7, 0.672, 0.1],
  [9, 17.52, 3.28, 0.879, 0.075],
  [13, 10.07, 1.25, 0.616, -0.005],
  [16, 0.55, 14.32, 0.753, 0.058],
  [18, 10.14, 5.54, 0.718, -0.015],
  [19, 0.65, 6.58, 0.935, -0.065],
  [23, 0.64, 11.77, 0.768, -0.064],
  [26, 10.59, 8.09, 0.814, -0.02],
  [32, 14.88, 10.67, 0.833, -0.05],
  [34, 20.02, 1.84, 0.549, 0.077],
];
/** For a phone (14 by 27 lines): fewer doubts, larger. */
// prettier-ignore
export const TALL: Spot[] = [
  [0, 2.13, 17.46, 0.937, 0.05],
  [1, 1.48, 9.92, 0.947, -0.021],
  [3, 0.47, 24.2, 0.406, -0.013],
  [9, 0.42, 11.98, 0.827, -0.063],
  [13, 0.57, 2.49, 0.834, -0.014],
  [16, 0.69, 19.82, 0.843, 0.03],
  [19, 0.99, 14.53, 1.045, 0.022],
  [26, 0.48, 7.47, 0.617, -0.065],
  [32, 0.4, 4.96, 0.656, -0.031],
];
