// Shared by the browser and server.mjs, so the server can check every step against the same walls.
(() => {
  const T = 32, W = 40, H = 28;
  const PLACES = [
    { id: 'office', name: '사무실', x: 3, y: 2, color: '#4f7cac', roof: '#2c4a6b' },
    { id: 'cafe', name: '카페', x: 29, y: 2, color: '#c98a4b', roof: '#7a4a24' },
    { id: 'class', name: '작업실', x: 3, y: 19, color: '#7a9e5f', roof: '#48663a' },
    { id: 'home', name: '우리집', x: 16, y: 2, color: '#d6705c', roof: '#8a3a32' }
  ];                                    // each is 8 x 5 tiles with its door at the bottom centre
  const FIELD = { x: 27, y: 17, w: 12, h: 10 };

  // ---- map ----
  const map = Array.from({ length: H }, () => Array(W).fill('g'));
  const fill = (x, y, w, h, c) => { for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) map[j][i] = c; };
  for (let i = 0; i < W; i++) { map[0][i] = map[H - 1][i] = 't'; }
  for (let j = 0; j < H; j++) { map[j][0] = map[j][W - 1] = 't'; }
  fill(2, 8, 36, 2, 'p'); fill(12, 10, 15, 8, 'p'); fill(18, 18, 3, 8, 'p'); fill(6, 24, 14, 2, 'p'); fill(6, 10, 2, 9, 'p');
  fill(21, 21, 7, 2, 'p');
  fill(18, 12, 4, 3, 'w');
  for (const p of PLACES) { fill(p.x, p.y, 8, 5, 'b'); fill(p.x + 3, p.y + 5, 2, 1, 'p'); }
  for (let i = 0; i < FIELD.w; i++) { map[FIELD.y][FIELD.x + i] = 'x'; map[FIELD.y + FIELD.h - 1][FIELD.x + i] = 'x'; }
  for (let j = 0; j < FIELD.h; j++) { map[FIELD.y + j][FIELD.x] = 'x'; map[FIELD.y + j][FIELD.x + FIELD.w - 1] = 'x'; }
  fill(FIELD.x, 21, 1, 2, 'p');
  for (const [x, y] of [[13, 3], [14, 5], [26, 4], [27, 6], [10, 12], [3, 13], [10, 16], [24, 24], [23, 26], [30, 12], [34, 14], [37, 11], [13, 21], [15, 19]]) map[y][x] = 't';
  for (const [x, y] of [[12, 6], [25, 6], [4, 11], [9, 14], [28, 11], [32, 13], [36, 14], [22, 25], [14, 20], [25, 19], [3, 16]]) map[y][x] = 'f';
  const solid = (tx, ty) => tx < 0 || ty < 0 || tx >= W || ty >= H || 'wtbx'.includes(map[ty][tx]);
  const free = (x, y) => ![[-9, -4], [9, -4], [-9, 6], [9, 6]].some(([a, b]) => solid(Math.floor((x + a) / T), Math.floor((y + b) / T)));
  globalThis.MannayoMap = { T, W, H, PLACES, FIELD, map, solid, free };
})();
