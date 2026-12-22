/**
 * Prepares a photograph or a film for the picture's last step. That step maps bright light onto
 * the screen like film does, which would grey out footage that is already finished, so this
 * works it backwards first: what comes out on screen is the footage as it was filmed.
 */
export const FILMED = /* glsl */ `
  vec3 filmed(vec3 c) {
    c = mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(0.04045, c));
    const mat3 back = mat3(0.64304, 0.05927, 0.00596, 0.31119, 0.93144, 0.06393, 0.04578, 0.00929, 0.93012);
    const mat3 front = mat3(1.76474, -0.14703, -0.03634, -0.67578, 1.16025, -0.16244, -0.08896, -0.01322, 1.19877);
    vec3 y = clamp(back * c, 0.0, 0.94);
    vec3 a = 1.0 - 0.983729 * y;
    vec3 b = 0.0245786 - 0.432951 * y;
    vec3 d = -(0.000090537 + 0.238081 * y);
    vec3 x = (-b + sqrt(max(b * b - 4.0 * a * d, 0.0))) / (2.0 * a);
    return max(front * x, 0.0) * 0.6;
  }`;
