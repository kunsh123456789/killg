"""Builds js/level.js (the big map) and checks the key/door route is completable.
Run: python3 tools/make_level.py"""
from collections import deque
W, H = 48, 40
g = [['.'] * W for _ in range(H)]

def hline(x0, x1, y, ch):
    for x in range(x0, x1 + 1): g[y][x] = ch
def vline(x, y0, y1, ch):
    for y in range(y0, y1 + 1): g[y][x] = ch
def box(x0, y0, x1, y1, ch):
    hline(x0, x1, y0, ch); hline(x0, x1, y1, ch); vline(x0, y0, y1, ch); vline(x1, y0, y1, ch)
def fill(x0, y0, x1, y1, ch):
    for y in range(y0, y1 + 1): hline(x0, x1, y, ch)
def put(pts, ch):
    for x, y in pts: g[y][x] = ch

box(0, 0, W - 1, H - 1, '#')
# ---- 1. start yard (outdoor) x1-14 y1-14
hline(1, 14, 15, '#')
put([(5, 5), (6, 5), (10, 10), (10, 11), (4, 11)], 'C')
fill(9, 3, 10, 4, '#')
# ---- 2. warehouse (metal, roofed) x15-35 y0-15
box(15, 0, 35, 15, '=')
put([(15, 7)], 'D')                          # from yard
put([(25, 15)], 'D')                         # to loading dock
for x in (20, 25, 30):
    for y in (5, 10): g[y][x] = '='
put([(17, 2), (18, 2), (17, 3), (22, 12), (23, 12), (28, 2), (29, 2), (33, 12), (33, 13), (32, 13)], 'C')
# ---- 3. office (concrete, roofed) x35-47 y0-21
box(35, 0, 47, 21, '%')
put([(35, 10)], 'D')                         # from warehouse
vline(40, 1, 20, '%'); vline(42, 1, 20, '%')
for y in (7, 14):
    hline(36, 39, y, '%'); hline(43, 46, y, '%')
for y in (4, 11, 18):
    g[y][40] = 'D'; g[y][42] = 'D'
# ---- 4. street (outdoor) x1-14 y16-38
put([(7, 15)], 'D')
fill(3, 19, 4, 22, '#'); fill(10, 20, 11, 24, '#'); fill(3, 27, 5, 29, '#'); fill(9, 31, 11, 33, '#')
put([(7, 25), (8, 25), (2, 34), (12, 36), (13, 36)], 'C')
vline(15, 16, 38, '#')
put([(15, 18), (15, 19)], '.')               # gap into the loading dock
# ---- 5. loading dock (outdoor) x16-34 y16-22
put([(19, 18), (20, 18), (19, 19), (29, 20), (30, 20), (33, 17)], 'C')
# ---- 6. slaughterhouse (tile, roofed) x15-35 y23-39
box(15, 23, 35, 39, '&')
g[23][25] = 'u'                              # blue door from the dock
hline(16, 28, 30, '&'); g[30][20] = '.'; g[30][21] = '.'
vline(28, 24, 29, '&'); g[26][28] = '.'
fill(18, 25, 19, 26, 'F'); fill(23, 26, 24, 27, 'F'); fill(19, 33, 20, 34, 'F'); fill(25, 34, 26, 35, 'F')
fill(31, 32, 32, 33, 'F')
# ---- 7. exit courtyard (outdoor) x36-46 y22-38
hline(36, 46, 21, '%')
g[22][35] = '%'                             # seal dock/courtyard corner
g[30][35] = 'r'                              # red door from the slaughterhouse
put([(39, 25), (40, 25), (44, 29), (38, 34)], 'C')
fill(42, 24, 43, 25, '#')

# ---- actors & items (must land on open floor)
def put(pts, ch):
    for x, y in pts:
        assert g[y][x] == '.', (ch, x, y, g[y][x])
        g[y][x] = ch
P = (3, 3)
put([P], 'P')
put([(44, 36)], 'X')                         # exit
put([(45, 19)], 'Y')                         # blue key: office, bottom-right room
put([(33, 37)], 'K')                         # red key: deep in the slaughterhouse
enemies = {
    'T': [(12, 2), (8, 8), (13, 12), (19, 7), (27, 8), (33, 4), (24, 3), (37, 3), (44, 9), (38, 17), (5, 18), (12, 27), (7, 36), (22, 20), (31, 18),
          (17, 28), (26, 25), (30, 36), (38, 27), (45, 33)],
    'G': [(12, 7), (32, 9), (18, 13), (41, 16), (45, 5), (2, 24), (13, 30), (27, 17), (33, 26), (22, 37), (41, 31), (37, 37), (46, 25)],
    'B': [(24, 7), (44, 16), (8, 37), (21, 28), (33, 30), (42, 35)],
}
for ch, pts in enemies.items(): put(pts, ch)
put([(2, 13), (37, 2), (44, 12), (12, 38), (17, 37), (34, 25), (46, 30)], 'h')
put([(13, 4), (34, 1), (38, 20), (2, 30), (16, 21), (29, 32), (40, 23)], 's')
put([(2, 8), (21, 14), (46, 1), (13, 20), (24, 22), (17, 24), (46, 38)], 'b')
lamps = [(7, 2), (3, 9), (12, 9), (20, 3), (30, 3), (20, 12), (30, 12), (25, 8), (38, 5), (44, 3), (41, 9), (38, 12), (45, 10), (41, 17), (38, 19),
         (6, 17), (12, 22), (2, 26), (7, 30), (12, 35), (3, 37), (18, 21), (26, 18), (33, 21), (39, 24), (45, 27), (36, 33), (43, 38), (40, 37)]
reds = [(21, 24), (32, 25), (17, 31), (24, 32), (30, 38), (34, 34)]
put(lamps, 'L'); put(reds, 'R')

ROOFS = [(16, 1, 34, 14), (36, 1, 46, 20), (16, 24, 34, 38)]
rows = [''.join(r) for r in g]
assert all(len(r) == W for r in rows)

# ---- route check
WALLS = set('#%=&FC')
def bfs(start, keys):
    seen = {start}; q = deque([start])
    while q:
        x, y = q.popleft()
        for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            nx, ny = x + dx, y + dy
            c = rows[ny][nx]
            if (nx, ny) in seen or c in WALLS: continue
            if c == 'u' and 'blue' not in keys: continue
            if c == 'r' and 'red' not in keys: continue
            seen.add((nx, ny)); q.append((nx, ny))
    return seen
a = bfs(P, set());        assert (45, 19) in a and (33, 37) not in a and (44, 36) not in a, 'blue key reachable, red key/exit locked'
b = bfs(P, {'blue'});     assert (33, 37) in b and (44, 36) not in b, 'red key behind blue door'
c = bfs(P, {'blue', 'red'}); assert (44, 36) in c, 'exit behind red door'
allc = {(x, y) for y in range(H) for x in range(W) if rows[y][x] not in WALLS}
unreach = [p for p in allc if p not in c]
assert not unreach, unreach
for ch in 'TGBhsbLR':
    for y, r in enumerate(rows):
        for x, cc in enumerate(r):
            pass

out = ["'use strict';",
       "// Generated by tools/make_level.py. One character per 2x2 m cell.",
       "// Walls: # brick, % concrete, = metal, & blood tile, F flesh, C crates.",
       "// D door, u blue-key door, r red-key door. Y blue key, K red key, X exit.",
       "// P player, T thug, G gunner, B brute, h health, s shells, b bullets, L lamp, R red light.",
       "const LEVEL = ["] + [f"  '{r}'," for r in rows] + ["];",
       "// Roofed (indoor) areas: [x0, y0, x1, y1] in cells, inclusive.",
       "const ROOFS = " + str([list(r) for r in ROOFS]) + ";"]
open('js/level.js', 'w').write('\n'.join(out) + '\n')
print('\n'.join(rows))
print('enemies', sum(len(v) for v in enemies.values()), 'lamps', len(lamps) + len(reds))
