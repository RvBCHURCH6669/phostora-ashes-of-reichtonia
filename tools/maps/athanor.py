# Lays out Athanor and writes data/maps/athanor.json and the walks of its people in data/crowds.json.
# The middle of the city (the hall, the street of the six houses, the pier) is where the story needs it; everything
# round it is built here. Run it from the project folder: python tools/maps/athanor.py
import json, random, subprocess
OX, OY = 42, 44
W, H = 200, 140
old = json.loads(subprocess.run(['git', 'show', '9b230cb:data/maps/athanor.json'], capture_output=True).stdout.decode('utf-8'))
rnd = random.Random(11)
R = lambda v: round(v, 2)

rows = [['g'] * W for _ in range(H)]
def fill(x0, y0, x1, y1, c):
    for y in range(max(0, int(y0)), min(H, int(y1))):
        for x in range(max(0, int(x0)), min(W, int(x1))): rows[y][x] = c
o = []; decor = []
def P(t, x, y, **k):
    if t == 'stall': t = rnd.choice(['stall', 'stall_1', 'stall_2', 'stall_3'])
    o.append({"type": t, "x": R(x), "y": R(y), **k})
def B(style, x, y, w, d, h, look=0, burn=0): o.append({"type": "building", "style": style, "x": R(x), "y": R(y), "w": w, "d": d, "h": h, "look": look, "burn": burn})
def D(kind, x, y, **k): decor.append({"kind": kind, "x": R(x), "y": R(y), **k})
def both(f): f(1); f(-1)
def tree(x, y, kind, look=None): P('tree', x, y, kind=kind, look=rnd.randint(0, 2) if look is None else look)

# ---- Sea, quay, streets
fill(0, 108, W, H, 'S')
fill(0, 104.9, W, 108, 'q'); fill(0, 102, W, 105, 'p')
fill(96, 108, 104, 113, 'q')
fill(2, 94, 198, 102, 'o'); fill(2, 78, 198, 85, 'o')
fill(70, 85, 74, 94, 'o'); fill(126, 85, 130, 94, 'o')
fill(93, 64, 107, 102, 'p')
fill(78, 64, 88, 71, 'o'); fill(112, 64, 122, 71, 'o'); fill(88, 64, 112, 78, 'p')
# The two arms of the harbour
fill(2, 108, 8, 127, 'p'); fill(176, 108, 183, 133, 'p')
fill(20, 108, 24, 114, 'q'); fill(150, 108, 153, 113, 'q'); fill(162, 108, 165, 113, 'q')

# ---- The upper city, which can only be looked at: it lies behind its wall
fill(0, 0, W, 52, 'T')
for x in range(0, 200, 20): B('aqueduct', x, 24, 20, 2, 9, x // 20)
for i, x in enumerate(range(20, 180, 20)): B('upper_wall', x, 52, 20, 1, 3, i)
fill(84, 40, 116, 52, 'H'); fill(30, 45, 170, 47, 'H'); fill(54, 33, 86, 35, 'H'); fill(114, 33, 146, 35, 'H'); fill(20, 34, 54, 36, 'H'); fill(146, 34, 180, 36, 'H')
B('great_temple', 87, 44, 26, 11, 8)
B('library', 56, 45, 20, 8, 7.6, 1)
B('theatre', 124, 46, 24, 10, 4)
B('tholos', 78, 46, 7, 5, 4.6)
B('monument', 117, 47, 3.4, 2, 4, 1)
B('gallery', 32, 45, 18, 3, 5.4, 2); B('longhall', 22, 46, 9, 5, 3.2, 1)
B('gallery', 152, 45, 16, 3, 5.4, 4); B('longhall', 170, 46, 9.4, 5, 3.4, 2)
for x, w, h, l in ((24, 6, 5, 2), (31, 5, 7, 4), (37, 6, 5, 1), (44, 5.4, 6, 7), (51, 5, 4.8, 3), (77, 5, 5, 5), (118, 5.4, 6.4, 8), (150, 6, 5, 6), (157, 5, 7, 10), (163, 6, 4.8, 9), (170, 5.4, 6, 11)): B('townhouse', x, 33, w, 4, h, l)
for x, w, h, l in ((60, 6, 5, 8), (67, 5, 6.4, 1), (124, 6, 5, 3), (131, 5, 7, 4), (137, 6, 5, 2)): B('townhouse', x, 30, w, 4, h, l)
for x in (54, 77, 86, 115.4, 122, 149.6): tree(x, 47.6, 'cypress')
for _ in range(110):
    x, y = rnd.uniform(1, 199), rnd.uniform(26, 47)
    if any(b['type'] == 'building' and b['x'] - 1 < x < b['x'] + b['w'] + 1 and b['y'] - b['d'] < y < b['y'] + 11 for b in o): continue
    tree(x, y, rnd.choice(['cypress', 'cypress', 'olive', 'green', 'olive']))
for x in range(0, 20, 3): tree(x + rnd.random(), 50 + rnd.random(), rnd.choice(['olive', 'cypress', 'green']))
for x in range(181, 200, 3): tree(x + rnd.random(), 50 + rnd.random(), rnd.choice(['olive', 'cypress', 'green']))

# ---- What the story knows: the hall, the six houses, the flags
KEEP = {'column', 'stump', 'spring', 'flag', 'pennon', 'smoke', 'ship', 'plank'}
for b in old['objects']:
    b = dict(b); x, y = b['x'], b['y']
    b['x'] = R(x + OX); b['y'] = R(y + OY)
    if b['type'] == 'building':
        if b['style'] in ('hall', 'legate', 'deephall', 'sunhouse', 'clanhall', 'glasshouse') or (b['style'] == 'spire' and y == 20): o.append(b)
        # Two houses that were hit once, with the masons in front of them
        elif b.get('burn') == 3 and b['style'] == 'manor': o.append(b)
        continue
    if b['type'] == 'smoke' and y < 20: b['z'] = 9
    if b['type'] in KEEP: o.append(b)
    elif 34 <= y < 40 and b['type'] not in ('tree', 'bush', 'tuft', 'lamp'): o.append(b)
    elif 50 <= y < 52.6 and b['type'] not in ('tree', 'bush', 'tuft'): o.append(b)

# ---- The square before the hall
D('rosette', 100, 74, r=3.9)
both(lambda e: D('pool', 100 + e * 18 - 3, 66, w=6, h=9)); fill(79, 66, 85, 75, 'w'); fill(115, 66, 121, 75, 'w')
for e in (1, -1):
    B('monument', 100 + e * 18 - 1.5, 64.6, 3, 1, 4, 0 if e < 0 else 2)
    for y in (66, 70.5, 75): P('lamp', 100 + e * 13.2, y)
    # Gardens in patterns on both sides, and the baths and a long gallery behind them
    gx = 100 + e * 34.5
    D('parterre', gx - 8.5, 64, w=17, h=12, look=0 if e > 0 else 1)
    fill(gx - 8.5, 64, gx + 8.5, 76, 'T')
    for y in range(64, 76):
        for x in range(int(gx - 9), int(gx + 9)):
            if abs(x + .5 - gx) < 1 or abs(y + .5 - 70) < 1 or ((x + .5 - gx) ** 2 + (y + .5 - 70) ** 2) ** .5 < 2.6: rows[y][x] = 'g'
    B('monument', gx - 1.5, 70.6, 3, 1, 4, 1 if e < 0 else 0)
    B('gallery', gx - 9, 61, 18, 3, 4.6, 3 + e)
    B('baths' if e > 0 else 'library', 100 + e * 57 - 9, 63, 18, 7, 4.6 if e > 0 else 6, 2)
    D('gravel', 0, 0, r=1, way=[[100 + e * 26, 77], [100 + e * 44.4, 76.6], [100 + e * 44.6, 66], [100 + e * 57, 65.6], [100 + e * 70, 67], [100 + e * 72, 77]])
    B('tholos', 100 + e * 74 - 3.5, 66, 7, 5, 4.4)
    B('pergola', 100 + e * 86 - 4, 64, 8, 2.4, 2.6, 2)
    D('bed', 100 + e * 86 - 5, 66, w=10, h=2, look=1 + e); D('bed', 100 + e * 86 - 5, 72, w=10, h=2, look=2 - e)
    for x in (47, 51.5, 62.5, 67): tree(100 + e * x, 68 + rnd.random() * 5, rnd.choice(['olive', 'olive', 'rose']))
    for x in (24.6, 44.4): P('tree', 100 + e * x, 63.6, kind='cypress', look=1)
    for x in (80, 92.5): P('tree', 100 + e * x, 69 + rnd.random(), kind='olive', look=0)
    for y in (58, 60.6): tree(100 + e * 14, y, 'cypress')

# ---- The street of the six houses, longer now at both ends
for x, w, l in ((3, 9.4, 0), (22, 9, 1), (35, 8.4, 2)): B('longhall', x, 77, w, 5, 3.1, l)
for x, w, h, l in ((13.4, 4, 4.8, 3), (18, 3.6, 6.6, 4), (31.4, 3.2, 4.8, 9)): B('townhouse', x, 77, w, 4, h, l)
B('stoa', 143, 77, 6, 3, 3, 1)
for x, w, l in ((158, 9, 2), (177, 9.4, 1), (188, 9, 3)): B('longhall', x, 77, w, 5, 3.1, l)
for x, w, h, l in ((168, 4, 4.8, 5), (172.6, 4, 6.4, 7)): B('townhouse', x, 77, w, 4, h, l)
for x in (8, 26, 40, 66.6, 90.6, 109.6, 133.4, 162, 180, 193): P('lamp', x, 84.6)
for x, y in ((14, 78.6), (36, 78.6), (168.6, 78.7), (176, 78.6)): P('pots', x, y)
for x, y in ((6, 79), (30, 78.5), (182, 78.6)): P('barrel', x, y)

# ---- The avenue: a carpet of stone, cypresses, and the arch at its foot
D('runner', 97, 78.4, w=6, h=20.6)
B('arch', 93, 100, 14, 2, 7)
D('steps', 93, 85, w=14, h=0.8)
for y in (80.6, 90, 96.4): P('lamp', 94, y); P('lamp', 106, y)

# ---- Houses between the avenue and the two lanes
for x, w, h, l, st in ((75, 4.4, 4.8, 3, 'townhouse'), (79.6, 5, 5.4, 2, 'townhouse'), (85, 7.4, 3, 0, 'longhall')): B(st, x, 93, w, 4, h, l)
for x, w, h, l, st in ((108, 5.4, 5, 8, 'townhouse'), (113.8, 7, 3.4, 5, 'villa'), (121.2, 4.4, 5.6, 7, 'townhouse')): B(st, x, 93, w, 4, h, l)
for x, w, h, l, st in ((137, 7.6, 3, 1, 'longhall'), (145, 5, 5.6, 4, 'townhouse'), (150.4, 5.4, 4.8, 6, 'townhouse')): B(st, x, 93, w, 4, h, l)
for x in (75.6, 84.6, 109, 120.6, 137.4, 150): D('bed', x, 86, w=3.4, h=1.4, look=int(x) % 4)

# ---- The market
fill(40, 85, 69, 102, 'p')
D('rosette', 54.5, 91, r=5.4)
B('monument', 53, 91.6, 3, 1, 4, 2)
for i, x in enumerate((42.6, 46.2, 62.8, 66.4)):
    for y in (87.6, 91.4, 95.4): P('stall', x, y)
for x, y in ((44.4, 98.6), (49.6, 98.8), (60.6, 98.6), (65, 98.8)): P('stall', x, y)
for x, y in ((41, 88.8), (48, 88.4), (61.2, 88.2), (68.2, 92.6), (48.2, 96), (61, 95.6)): P('pots', x, y)
for x, y in ((41.2, 93), (68, 89), (48.4, 92.4)): P('cargo', x, y)
for x, y in ((41, 86.4), (68, 86.4), (41, 100.6), (68, 100.6)): tree(x, y, 'olive', 0)
for x in (51, 58): P('lamp', x, 86.4); P('lamp', x, 97)

# ---- The ship sheds, and trees behind them
fill(2, 85, 40, 94, 'g')
for i in range(4): B('shipshed', 5 + i * 8, 103, 7, 8, 4, i)
for x in range(4, 39, 4): tree(x + rnd.random() * 2, 87 + rnd.random() * 2, rnd.choice(['green', 'olive', 'cypress', 'rose']))
for x, y in ((38.4, 101), (38.6, 98.6)): P('cargo', x, y)
for i, x in enumerate((12.6, 20.6, 28.6)): P('barrel', x, 103.4)

# ---- The park
fill(158, 85, 198, 102, 'g')
D('parterre', 162, 87, w=15, h=12, look=2); fill(162, 87, 177, 99, 'T')
for y in range(87, 99):
    for x in range(162, 177):
        if abs(x + .5 - 169.5) < 1 or abs(y + .5 - 93) < 1 or ((x + .5 - 169.5) ** 2 + (y + .5 - 93) ** 2) ** .5 < 2.8: rows[y][x] = 'g'
P('spring', 169.5, 93.2)
D('pool', 181, 88, w=12, h=5); fill(181, 88, 193, 93, 'w')
D('gravel', 0, 0, r=1, way=[[158, 100], [178, 100.2], [179, 86.4], [195, 86.4], [195.2, 95], [179, 95.2]])
D('gravel', 0, 0, r=1, way=[[159.6, 86], [159.8, 100]]); D('gravel', 0, 0, r=0.8, way=[[159.8, 93], [162, 93]]); D('gravel', 0, 0, r=0.8, way=[[177, 93], [179, 93]])
B('pergola', 183, 99, 9, 2.4, 2.6, 4)
B('tholos', 188, 85.6, 5, 3, 3)
for x, y, k in ((180, 97.6, 'olive'), (194.6, 97.6, 'olive'), (196.6, 90, 'cypress'), (196.6, 87, 'cypress'), (178, 86, 'rose'), (161, 101, 'rose'), (175, 101.2, 'green'), (196, 101, 'green')): tree(x, y, k)
for x, y in ((182, 95.6), (187, 94.6), (192, 95.6)): P('bush', x, y, kind='rose', look=1)

# ---- The quay and the harbour
D('gravel', 0, 0, r=0, way=[[0, 0], [0, 0]]) if False else None
for x in (*range(42, 92, 10), *range(108, 176, 10), 188, 196): P('bollard', x, 107.4)
for x in (46, 60, 74, 88, 112, 126, 140, 154, 168, 190): P('lamp', x, 102.6)
for x, y, t in ((44, 104, 'cargo'), (56, 104.4, 'cargo'), (80, 104.2, 'cargo'), (84.6, 103.8, 'stall'), (88, 104.6, 'stall'), (115, 104.2, 'cargo'), (119.4, 103.8, 'stall'), (124, 104.6, 'cargo'), (142, 103.8, 'stall'), (148, 104.4, 'cargo'), (157, 104.3, 'cargo'), (171, 104, 'stall'), (186, 104.3, 'cargo'), (66, 104.4, 'pots'), (134, 104, 'pots')): P(t, x, y)
for x, y in ((37, 106.4), (69, 106.6), (131, 106.6), (159, 106.5), (194, 106.4)): P('nets', x, y)
for x, y in ((22, 105.8), (23, 106.4), (97.2, 111.8), (151, 106), (163.6, 106)): P('barrel', x, y)
B('lighthouse', 177, 131, 5, 4, 12)
for y in (112, 118, 124): P('bollard', 176.6, y); P('bollard', 182.4, y); P('bollard', 7.4, y); P('lamp', 5, y - 2.6)
B('monument', 3.4, 126, 3.2, 1, 4, 0); P('lamp', 179.5, 115); P('lamp', 179.5, 121.6)
P('ship', 10.6, 121, id='lying3', set=1); P('ship', 146, 127, id='lying4', set=1)
for i, (x, y) in enumerate(((26, 111.6), (155, 111.6), (167, 112), (185.6, 111), (92, 111.8))): P('boat', x, y, id=f'boat{i}')

# ---- What grows between everything
def free(x, y):
    if rows[int(y)][int(x)] != 'g': return False
    for d in decor:
        if d['kind'] in ('parterre', 'bed', 'pool') and d['x'] - .3 < x < d['x'] + d['w'] + .3 and d['y'] - .3 < y < d['y'] + d['h'] + .3: return False
        if d['kind'] == 'gravel':
            for (ax, ay), (bx, by) in zip(d['way'], d['way'][1:]):
                dx, dy = bx - ax, by - ay; k = max(0, min(1, ((x - ax) * dx + (y - ay) * dy) / ((dx * dx + dy * dy) or 1)))
                if ((x - ax - dx * k) ** 2 + (y - ay - dy * k) ** 2) ** .5 < d['r'] + .5: return False
    return not any(b['type'] == 'building' and b['x'] - .6 < x < b['x'] + b['w'] + .6 and b['y'] - b['d'] < y < b['y'] + .5 for b in o)
def grow(x0, x1, y0, y1, trees, bushes, tufts):
    for t, n in (('tree', trees), ('bush', bushes), ('tuft', tufts)):
        for _ in range(n):
            x, y = rnd.uniform(x0, x1), rnd.uniform(y0, y1)
            if not free(x, y): continue
            if t == 'tree' and any(b['type'] in ('tree', 'monument') and abs(b['x'] - x) < 2.6 and abs(b['y'] - y) < 2 for b in o): continue
            P(t, x, y, kind=rnd.choice(['olive', 'cypress', 'green', 'rose', 'olive']) if t == 'tree' else rnd.choice(['green', 'rose', 'rose']) if t == 'bush' else rnd.choice(['green', 'gold', 'rose', 'rose']), look=rnd.randint(0, 2))
grow(2, 77, 53, 63, 22, 10, 40); grow(123, 198, 53, 63, 22, 10, 40)
grow(2, 77, 64, 77, 10, 22, 90); grow(123, 198, 64, 77, 10, 22, 90)
grow(74.4, 92.6, 85.4, 88.6, 5, 8, 26); grow(107.4, 125.6, 85.4, 88.6, 5, 8, 26); grow(130.4, 157.6, 85.4, 88.6, 7, 10, 34)
grow(2, 40, 86, 93.6, 4, 12, 40); grow(158, 198, 85, 102, 0, 14, 60)

d = {"id": "athanor", "theme": "athanor", "peaceful": True, "outdoors": True, "start": {"x": old['start']['x'] + OX, "y": R(old['start']['y'] + OY)}}
lines = ['{'] + [f' {json.dumps(k)}: {json.dumps(v)},' for k, v in d.items()] + [' "decor": ['] + [f'  {json.dumps(b)}' + (',' if i < len(decor) - 1 else '') for i, b in enumerate(decor)] + [' ],', ' "rows": [']
lines += [f'  {json.dumps("".join(r))}' + (',' if i < H - 1 else '') for i, r in enumerate(rows)] + [' ],', ' "objects": [']
lines += [f'  {json.dumps(b)}' + (',' if i < len(o) - 1 else '') for i, b in enumerate(o)] + [' ]', '}']
open('data/maps/athanor.json', 'w', encoding='utf-8', newline='\n').write('\n'.join(lines) + '\n')

# ---- The walks and the little groups of people
c = json.loads(open('data/crowds.json', encoding='utf-8').read()); a = c['athanor']
a['walks'] = [{"way": w, "wide": k} for w, k in (
    ([[98.6, 105], [98.6, 92], [98.4, 82], [95, 77]], .9), ([[101.8, 77.4], [101.4, 85], [101.4, 94], [101.8, 105]], .9),
    ([[40, 102.8], [80, 102.7], [98, 102.8], [116, 102.7], [174, 102.8]], .5), ([[40, 98], [78, 97.8], [92, 98.2]], 1.8), ([[108, 98.2], [122, 97.8], [157, 98]], 1.8),
    ([[6, 82.4], [30, 82], [66, 82], [92, 82.2]], 1.2), ([[107, 82.2], [132, 82], [160, 82.2], [194, 82.4]], 1.2), ([[72.4, 96], [72.4, 84.5]], .9), ([[128.4, 96], [128.4, 84.5]], .9),
    ([[40, 106.2], [82, 106.2], [92, 106.2]], .4), ([[108, 106.2], [122, 106.2], [174, 106.2]], .4), ([[90, 68.6], [90, 74.4], [94.6, 75.6]], .8), ([[110, 68.6], [109.6, 74.2], [105.6, 75.6]], .8),
    ([[50, 83], [78, 82.6], [100, 81], [122, 82.8], [150, 83]], .8), ([[92, 75], [78, 80.6], [56, 80.8]], .6),
    ([[44.4, 86.6], [44.4, 97], [54.4, 97.4], [64.6, 97], [64.6, 86.6], [54.4, 85.8]], .7), ([[56, 85.6], [59.6, 90], [59.4, 95.6], [55, 98]], .6),
    ([[159.8, 100], [178, 100.2], [179, 86.6], [195, 86.6], [195, 95], [179, 95]], .5), ([[126, 76.6], [144.4, 76.4], [144.6, 66.4], [157, 65.8], [170, 67.2]], .5), ([[74, 76.6], [55.6, 76.4], [55.4, 66.4], [43, 65.8], [30, 67.2]], .5),
    ([[179.5, 104], [179.5, 116], [179.5, 128]], 1.4), ([[5, 105], [5, 114], [5, 123]], 1), ([[9, 106.2], [36, 106.2]], .4))]
a['groups'] = [{"x": x, "y": y, "n": n} for x, y, n in ((95.4, 96.6, 2), (54.5, 95.4, 3), (102.6, 72.4, 3), (88, 99.6, 3), (111.6, 99.8, 3), (91, 104.6, 2), (113, 105, 2), (76, 99.8, 2), (125, 99.6, 3), (97.4, 72.6, 2), (86.6, 80.6, 3), (113, 80.4, 3), (61.4, 81.4, 2), (140, 80.8, 3), (72.4, 81, 2), (127.6, 80.8, 2), (146, 82.8, 2), (48, 82.4, 2), (50.4, 93.4, 3), (59, 88, 2), (169.6, 96.4, 3), (186, 95.4, 2), (150, 99.6, 2), (135, 99.8, 2), (22, 83, 2), (184, 83, 2), (166, 105, 2))]
a['people'] = {"low": 34, "medium": 66, "high": 104}
a['acts'] = {"troupe": {"drill": ["azure", "azure_woman", "azure"], "sergeant": "azure_captain", "orders": ["Shields together! TOGETHER!", "Again. This time all of you.", "Eyes forward, not on the sea!", "Good. Again."], "children": ["city_boy", "city_girl", "city_wean"], "player": "city_lyre", "listeners": ["city_sage", "city_girl", "city_gardener_m"], "gardener": ["city_gardener", "city_gardener_m"]},
  "scenes": [{"kind": k, "x": x, "y": y, "a": f, "section": ""} for k, x, y, f in (("play", 54.6, 84.4, 0), ("pipe", 169.6, 97, 0), ("drill", 151, 100.4, 0), ("garden", 135, 76.6, 0), ("garden", 64.6, 76.6, 0), ("play", 104, 71, 0), ("pipe", 60.8, 99.4, 0), ("garden", 183, 94.6, 0), ("drill", 20, 83, 0))]}
open('data/crowds.json', 'w', encoding='utf-8', newline='\n').write(json.dumps(c, ensure_ascii=False, indent=1) + '\n')
print(W, H, len(o), 'things,', len(decor), 'pictures on the ground')
