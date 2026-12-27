#!/usr/bin/env python3
"""Headless smoke test for editor.html: loads the sample, draws a wall and a flow, places a pipe, then drags parts, ends and
whole walls with the mouse, connects, joins, and checks a route. Saves screenshots.

Usage: python3 tools/editor_smoke.py [--out /tmp/editor]   (needs: pip install playwright; a Chrome or Chromium)
It serves the repo on a free local port, so no server needs to be running. Exit code 1 on a page error.
"""
import argparse, contextlib, json, http.server, os, socketserver, subprocess, sys, threading
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

def serve():
    class Quiet(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a): pass
    handler = lambda *a, **k: Quiet(*a, directory=ROOT, **k)
    httpd = socketserver.TCPServer(('127.0.0.1', 0), handler)
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    return httpd

def open_editor(pg, port):
    """The editor as it is for a new visitor. → grid units to page pixels, from the editor's own view"""
    pg.goto(f'http://127.0.0.1:{port}/editor.html'); pg.evaluate('localStorage.clear()'); pg.reload(); pg.wait_for_function('QuantaEditor.world.on()'); pg.wait_for_timeout(100)
    box = pg.locator('#cv').bounding_box()
    def at(gx, gy):
        v = pg.evaluate('(() => { const vb = document.getElementById("cv").viewBox.baseVal; return [vb.x, vb.y, vb.width]; })()')
        s = box['width'] / v[2]; return box['x'] + (gx - v[0]) * s, box['y'] + (gy - v[1]) * s
    return at

def mouse(pg, at):
    """What the mouse work needs. Coordinates in g."""
    corner = {'R': 2, 'face': 'R', 'back': 'S'}
    def wall(id, pts, **o): return dict({'id': id, 'pts': pts, 'weight': 'std', 'side': 1, 'corners': [dict(corner) for _ in pts[2:]]}, **o)
    def load(walls=(), flows=(), items=(), more=()):
        pg.keyboard.press('v')
        pg.evaluate('(l) => { QuantaEditor.level = l; }', {'format': 'quanta-grammar/1', 'name': 't', 'box': [0, 0, 32.5, 40], 'floors': [{'id': 'F1', 'walls': list(walls), 'flows': list(flows), 'items': list(items)}, *more]})
    def drag(a, b, keys=()):
        for k in keys: pg.keyboard.down(k)
        pg.mouse.move(*at(*a)); pg.mouse.down(); (x0, y0), (x1, y1) = at(*a), at(*b)
        for i in range(1, 9): pg.mouse.move(x0 + (x1 - x0) * i / 8, y0 + (y1 - y0) * i / 8)
        pg.mouse.up()
        for k in keys: pg.keyboard.up(k)
        pg.wait_for_timeout(450)       # so two presses are never a double-click
    click = lambda x, y: (pg.mouse.move(*at(x, y)), pg.mouse.click(*at(x, y)))
    return wall, load, drag, click

def interactions(pg, at, check, out):
    """Mouse work on small levels made for it."""
    wall, load, drag, click = mouse(pg, at)
    W = lambda i=0: [[round(v, 3) for v in p] for p in pg.evaluate('(i) => QuantaEditor.level.floors[0].walls[i].pts', i)]
    n = lambda: pg.evaluate('QuantaEditor.level.floors[0].walls.length')
    U = [[4, 6], [14, 6], [14, 18], [26, 18]]

    shown = lambda: pg.locator('#help').is_visible()
    a = shown(); pg.locator('#helpbtn').click(); b = shown(); pg.locator('#helpclose').click(); check('the help stays out of the way until asked for', (a, b, shown()) == (False, True, False), (a, b, shown()))
    load([wall('a', U)]); drag((13.5, 12), (18.5, 14)); check('a vertical part moves left-right only', W() == [[4, 6], [19, 6], [19, 18], [26, 18]], W())
    pg.keyboard.press('Control+z'); check('one undo takes the drag back', W() == U, W())
    drag((8, 6.4), (11, 9.4)); check('a horizontal part moves up-down only', W() == [[4, 9], [14, 9], [14, 18], [26, 18]], W())
    pg.keyboard.press('Control+z'); drag((13.5, 12), (40, 12)); check('a part stops before its neighbour is too short', W() == [[4, 6], [24, 6], [24, 18], [26, 18]], W())
    load([wall('a', U)]); drag((13.5, 12), (16.5, 13), ['Shift']); check('Shift moves the whole wall', W() == [[7, 7], [17, 7], [17, 19], [29, 19]], W())
    load([wall('a', U)]); click(8, 6.4); pg.wait_for_timeout(450); m = pg.evaluate('QuantaEditor.moveHandle()'); drag(m, (m[0] + 2, m[1] + 3)); check('the cross handle moves the whole wall', W() == [[6, 9], [16, 9], [16, 21], [28, 21]], W())
    load([wall('a', U)]); click(8, 6.4); u0 = W(); pg.keyboard.press('Control+z'); check('a click adds no undo step', W() == u0, W())
    drag((26, 18), (29.1, 18.2)); check('an end drags longer', W()[-1] == [29, 18], W())
    # double-click adds a point; dragging one side of it makes a jog
    load([wall('a', [[4, 10], [24, 10]])]); click(20, 10.4); pg.wait_for_timeout(500); pg.mouse.dblclick(*at(14, 10.4)); check('double-click adds a point', len(W()) == 3, W()); pg.wait_for_timeout(500)
    drag((20, 10.5), (20, 13.5)); check('dragging one side of it makes a 45° jog', W() == [[4, 10], [14, 10], [17, 13], [24, 13]], W()); pg.screenshot(path=out + '-jog.png')
    click(14, 10); pg.keyboard.press('Delete'); check('no free angle when a point goes', W() == [[4, 10], [14, 10], [17, 13], [24, 13]], W())
    # carrying a wall on, and connecting
    load([wall('a', [[4, 6], [14, 6]])]); pg.keyboard.press('w'); click(14.2, 6.1); click(14, 14); pg.keyboard.press('Enter'); check('the wall tool carries a wall on from its end', n() == 1 and W() == [[4, 6], [14, 6], [14, 14]], W())
    load([wall('a', [[14, 6], [4, 6]], side=-1)]); pg.keyboard.press('w'); click(14, 6); click(20, 6); click(20, 14); pg.keyboard.press('Enter'); check('from its start too, straight on without a corner', n() == 1 and W() == [[4, 6], [20, 6], [20, 14]], W())
    load([wall('a', [[4, 6], [14, 6]]), wall('b', [[4, 20], [28, 20]])]); pg.keyboard.press('w'); click(22, 10); click(22.1, 19.8); check('reaching a wall connects and finishes', n() == 3 and W(2) == [[22, 10], [22, 20]], W(2)); pg.screenshot(path=out + '-tee.png')
    pg.keyboard.press('v'); drag((10, 20.5), (10, 25.5)); check('a connected end follows the wall it sits on', W(1)[0] == [4, 25] and W(2) == [[22, 10], [22, 25]], [W(1), W(2)])
    drag((10, 25.5), (10, 28.5), ['Alt']); check('with Alt it stays behind', W(1)[0] == [4, 28] and W(2) == [[22, 10], [22, 25]], [W(1), W(2)])
    load([wall('a', [[4, 6], [14, 6]]), wall('b', [[14, 6], [14, 18]], weight='heavy')]); drag((13, 12), (17, 12)); check('walls that share an end stay connected', W(0) == [[4, 6], [18, 6]] and W(1)[0] == [18, 6], [W(0), W(1)]); pg.screenshot(path=out + '-connected.png')
    check('different weights cannot join', pg.locator('button', has_text='Join into one wall').first.is_disabled())
    load([wall('a', [[4, 6], [14, 6]]), wall('b', [[14, 6], [14, 18]])]); click(8, 6.4); pg.locator('button', has_text='Join into one wall').click(); check('Join makes one wall', n() == 1 and W() == [[4, 6], [14, 6], [14, 18]], W())
    # a flow's part, a grate in a wall, the checkpoint's opening
    load([], [{'id': 'f', 'colour': 'P', 'side': 1, 'pts': [[4, 6], [14, 6], [14, 18]], 'widths': [1, 2], 'corners': [{'R': 2, 'inner': 'R', 'outer': 'S'}], 'conduit': ['both', 'both']}])
    drag((13, 14), (17, 14)); f = pg.evaluate('QuantaEditor.level.floors[0].flows[0].pts'); check('a part of a flow moves too', f[0] == [4, 6] and f[1][0] == f[2][0] == 18 and f[1][1] == 6, f)
    load([wall('a', [[14, 2], [14, 30]], weight='heavy')]); pg.keyboard.press('g'); click(13, 12); g = pg.evaluate('QuantaEditor.level.floors[0].items[0]'); check('a grate takes the wall\'s direction and weight', (g['dir'], g['x'], g['y'], g['depth']) == ('v', 12, 10, 2), g)
    pg.keyboard.press('v'); drag((13, 24), (17, 24)); g = pg.evaluate('QuantaEditor.level.floors[0].items[0]'); check('and moves with it', g['x'] == 16 and W()[0] == [18, 2], g)
    load([wall('a', [[4, 18.5], [10, 18.5]])], [], [{'id': 'c', 'type': 'checkpoint', 'x': 22, 'y': 20, 'd': 12, 'entries': [180]}]); click(7, 18.8); pg.wait_for_timeout(450); drag((10, 18.5), (15.6, 18.8)); check('an end snaps to a checkpoint opening', W()[-1] == [16, 18.5], W())
    # a current along a tunnel, a slogan, the black round a chamber, a corner of a mass
    F = lambda: pg.evaluate('QuantaEditor.level.floors[0]')
    tube = [wall('l', [[10, 36], [10, 20]], side=-1), wall('r', [[16, 36], [16, 20]])]
    load(tube, [], [{'id': 'c', 'type': 'checkpoint', 'x': 13, 'y': 14.5, 'd': 12, 'entries': [90], 'entry': 6}])
    pg.keyboard.press('c'); click(12, 34); click(12, 16); pg.keyboard.press('Enter'); c = F()['currents'][0]; check('a current settles in the middle of the tunnel', c['pts'] == [[13, 34], [13, 16]] and c['widths'] == [6], c)
    pg.keyboard.press('v'); click(25, 38); click(13, 26); check('it can be picked', 'Current' in pg.locator('#props h3').inner_text() or 'CURRENT' in pg.locator('#props h3').inner_text(), pg.locator('#props').inner_text())
    pg.wait_for_timeout(450); drag((13, 30), (13, 32), ['Shift']); c = F()['currents'][0]; check('and moved', c['pts'] == [[13, 36], [13, 18]], c)
    pg.wait_for_timeout(450); drag((13, 18), (13, 15)); c = F()['currents'][0]; check('its end drags too', c['pts'] == [[13, 36], [13, 15]], c)
    pg.keyboard.press('l'); click(21, 24); s = F()['items'][-1]; check('a slogan is a large word in a banner', s['type'] == 'text' and s['banner'] == 'colour' and s['size'] == 6, s)
    pg.locator('#props select').first.select_option(label='FORWARD'); s = F()['items'][-1]; check('its word is chosen from a list', (s['text'], s['caption']) == ('SU SU ME', 'FORWARD'), s)
    pg.keyboard.press('v'); click(25, 2); click(24, 34); check('a word is picked anywhere on its banner', pg.evaluate('QuantaEditor.sel.id') == s['id'])
    click(13, 7.5); pg.locator('button', has_text='Black ground round it').click(); m = [i for i in F()['items'] if i['type'] == 'mass']; check('black ground comes round a chamber', len(m) == 2 and len(m[0]['pts']) > 20, m); pg.screenshot(path=out + '-current-slogan.png')
    pg.locator('button', has_text='Fit the black round it again').click(); check('and once only', len([i for i in F()['items'] if i['type'] == 'mass']) == 2)
    load([], [], [{'id': 'm', 'type': 'mass', 'pts': [[4, 4], [14, 4], [14, 14], [4, 14]]}]); click(9, 9); pg.wait_for_timeout(500); pg.mouse.dblclick(*at(9, 4)); check('double-click adds a corner to a mass', len(F()['items'][0]['pts']) == 5, F()['items']); pg.wait_for_timeout(500)
    drag((9, 4), (9, 2)); check('which drags', [9, 2] in F()['items'][0]['pts'], F()['items']); click(9, 2); pg.keyboard.press('Delete'); check('and deletes', len(F()['items']) == 1 and len(F()['items'][0]['pts']) == 4, F()['items'])
    # Start to End
    room = [wall('l', [[4, 4], [4, 36]]), wall('r', [[10, 36], [10, 4]]), wall('x', [[4, 20], [10, 20]])]
    ends = [{'id': 's', 'type': 'start', 'x': 7, 'y': 8}]
    load([dict(w, side=1) for w in room], [], ends); pg.keyboard.press('n'); click(7, 30); pg.wait_for_timeout(700)
    r = pg.evaluate('QuantaEditor.route'); check('the way round is found', r['ok'], r['msg']); pg.screenshot(path=out + '-route.png')
    load([dict(w, pts=[[p[0], {4: 0, 36: 40}.get(p[1], p[1])] for p in w['pts']]) for w in room], [], ends + [{'id': 'e', 'type': 'end', 'x': 7, 'y': 30}]); pg.wait_for_timeout(700)
    r = pg.evaluate('QuantaEditor.route'); check('a closed way is reported, with the wall in it', not r['ok'] and r['blocks'][0]['ref'] == 'x', r['msg'] + str(r['blocks'])); pg.screenshot(path=out + '-blocked.png')

def world(pg, port, check, args):
    """The levels of the game, in their world."""
    at = open_editor(pg, port); wall, load, drag, click = mouse(pg, at); out = args.out
    check('the editor opens the world of the game', pg.locator('#levels').inner_text().split() == 'World First light Slant Junction + level'.split(), pg.locator('#levels').inner_text())
    # every level of the game: each current and word can be picked where you see it, and looking changes nothing
    pg.on('dialog', lambda d: d.accept())
    for name in ['First light', 'Slant', 'Junction']:
        pg.click('#open'); pg.locator('dialog button', has_text=name).click(); pg.wait_for_timeout(300); before = pg.evaluate('JSON.stringify(QuantaEditor.level)'); missed = []
        spots = pg.evaluate('''() => { const G = QuantaGrammar, f = QuantaEditor.level.floors[0];
          return f.currents.map((c) => [c.id, [0.3, 0.6, 0.8].map((k) => { const L = G.currentLine(c); return G.plAt(L, G.plLen(L) * k); })]).concat(f.items.filter((t) => t.type === 'text').map((t) => { const B = G.script.box(t); return [t.id, [[(B[0][0] + B[3][0]) / 2, (B[0][1] + B[3][1]) / 2]]]; })); }''')
        b = pg.evaluate('QuantaEditor.level.box'); inside = lambda q: b[0] < q[0] < b[2] and b[1] < q[1] < b[3]; spots = [(i, [q for q in points if inside(q)]) for i, points in spots if any(inside(q) for q in points)]
        for i, points in spots:                                 # currents may share a stretch, or run under a word: one free spot is enough
            got = []
            for x, y in points:
                click(x, y); got.append(pg.evaluate('QuantaEditor.sel && QuantaEditor.sel.id')); pg.keyboard.press('Escape'); pg.wait_for_timeout(420)
                if got[-1] == i: break
            else: missed.append((i, got))
        check(name + ': its currents and words can be picked, and picking changes nothing', not missed and pg.evaluate('JSON.stringify(QuantaEditor.level)') == before, missed); pg.screenshot(path=out + '-' + name.split()[0].lower() + '.png')
    pg.click('#open'); pg.locator('dialog button', has_text='First light').click(); pg.wait_for_timeout(300)
    cam = pg.locator('label.tall', has_text='Camera').locator('textarea'); check('the camera is in the panel', cam.input_value().splitlines()[:2] == ['y-12 1.3× x12', 'y-36 1×'], cam.input_value())
    cam.fill('y-14 1.5\ny-44 1× x14'); cam.dispatch_event('change'); check('and can be changed', pg.evaluate('QuantaEditor.level.play.shots') == [{'y': -14, 'zoom': 1.5}, {'y': -44, 'zoom': 1, 'x': 14}], pg.evaluate('QuantaEditor.level.play.shots')); pg.click('#undo')
    # the game's levels: open one, change it, and get a file to propose
    pg.keyboard.press('v')
    pg.click('#open'); pg.locator('dialog button', has_text='First light').click(); pg.wait_for_timeout(400)
    F = lambda: pg.evaluate('QuantaEditor.level.floors[0]')
    check('a level of the game opens', pg.evaluate('QuantaEditor.level.id') == 'first-light' and F()['flows'][0].get('pulse') == {'on': 12, 'off': 42}); pg.screenshot(path=out + '-level.png')
    pg.locator('aside button', has_text='Does it win').click(); pg.wait_for_timeout(200); check('its way to win is tried', 'Yes: it wins' in pg.locator('aside').inner_text())
    pg.click('#propose'); pg.wait_for_timeout(200); check('unchanged, there is nothing to propose', 'nothing to propose' in pg.locator('dialog').inner_text()); pg.click('dialog .x')
    pg.keyboard.press('u'); click(5, -74); check('a poster is placed', F()['items'][-1]['type'] == 'poster'); pg.keyboard.press('v')
    pg.click('#propose'); pg.wait_for_timeout(500); t = pg.locator('dialog').inner_text(); href = pg.locator('dialog a.btn').get_attribute('href'); check('a change is checked, saved as its file, and has a place to go', 'way to win works' in t and 'Save world.json' in t and href.endswith('/upload/main/levels'), t + href); pg.screenshot(path=out + '-propose.png')
    with pg.expect_download() as d: pg.locator('dialog button', has_text='Save').click()
    j = json.load(open(d.value.path())); check('the file is the world, with the level changed', d.value.suggested_filename == 'world.json' and [l['id'] for l in j['levels']] == ['first-light', 'slant', 'junction'] and len([i for i in j['floors'][0]['items'] if i['type'] == 'poster']) == 1, j['levels']); pg.click('dialog .x')
    # the world: go to a level by what you see of it, drag its frame, change what two levels share, a new level
    pg.click('#undo'); pg.wait_for_timeout(100); id = lambda: pg.evaluate('QuantaEditor.level.id'); changed = lambda: pg.evaluate('QuantaEditor.world.changed()'); tab = lambda t: (pg.locator('#levels button', has_text=t).click(), pg.wait_for_timeout(100))
    check('undone, the world is as in the game', changed() == [], changed()); tab('World'); pg.screenshot(path=out + '-world.png')
    check('the world has no level in hand, and lists the route', id() is None and [b.strip() for b in pg.locator('#props .list button').all_inner_texts()] == ['First light', 'Slant', 'Junction'] and not pg.evaluate("QuantaEditor.level.floors[0].items.some((i) => i.type === 'start' || i.shut)"), pg.locator('#props').inner_text()[:300])
    click(60, -150); check('a click on open ground stays there', id() is None); pg.wait_for_timeout(420); x, y = at(60, -150); pg.mouse.dblclick(x, y); pg.wait_for_timeout(100); check('a double click goes to the level of that frame', id() == 'slant', id()); tab('First light')
    tab('Slant')
    check('the old route goes', pg.evaluate('!QuantaEditor.route || Math.min(...QuantaEditor.route.legs[0].pts.map((p) => p[1])) < -215'), pg.evaluate('QuantaEditor.route')); pg.wait_for_timeout(500); legs = pg.evaluate('QuantaEditor.route.legs[0].pts'); check('and its own route is drawn', min(p[1] for p in legs) < -215, legs)
    pg.keyboard.press('Escape'); tab('Slant'); b = pg.evaluate('QuantaEditor.level.box'); m = (b[1] + b[3]) / 2; drag((b[2], m), (b[2] + 5, m)); check('the frame drags by its sides', pg.evaluate('QuantaEditor.level.box')[2] == b[2] + 5 and changed() == ['slant'], changed())
    pg.click('#undo'); tab('First light'); pg.evaluate("QuantaEditor.sel = { kind: 'flow', id: 'crossing' }"); drag((28, -114), (30, -114)); check('a change to a flow reaches the levels it lies near', changed() == ['first-light', 'slant'], changed()); pg.wait_for_function("document.getElementById('others').innerText.includes('wins as easily')", timeout=15000); check('which is played again', 'Slant' in pg.locator('#others').inner_text()); pg.screenshot(path=out + '-shared.png')
    pg.evaluate("QuantaEditor.sel = { kind: 'item', id: 'stop-1' }"); check('a stop is the end of one level and the start of the next', 'First light ends here. Slant starts here' in pg.locator('#props').inner_text(), pg.locator('#props').inner_text()[:200])
    pg.reload(); pg.wait_for_function('QuantaEditor.world.on()'); check('it is still there after a reload', changed() == ['first-light', 'slant'], changed())
    pg.click('#open'); pg.locator('dialog button', has_text='Drop my changes').click(); pg.wait_for_timeout(100); check('and can be dropped', changed() == [], changed())
    tab('+ level'); check('a new level begins at the last stop', pg.evaluate('QuantaEditor.world.world.levels[3].from.stop') == 'stop-3'); y = pg.evaluate('QuantaEditor.level.box[1]')
    pg.keyboard.press('k'); click(19, y + 12); pg.keyboard.press('n'); click(20, y + 13); L = pg.evaluate('QuantaEditor.world.world.levels[3]'); check('an End in a chamber makes it the stop', L.get('to', {}).get('stop') == 'stop-4', L); pg.screenshot(path=out + '-new-level.png')
    pg.keyboard.press('v'); drag((19 + 7, y + 12), (19 + 7, y + 15)); E = pg.evaluate("QuantaEditor.level.floors[0].items.filter((i) => i.type === 'end' || i.id === 'stop-4').map((i) => i.y)"); check('and moves as one', E == [y + 15, y + 15], E)
    pg.locator('aside button', has_text='Take this level out').click() if pg.locator('aside button', has_text='Take this level out').count() else (pg.keyboard.press('Escape'), pg.locator('aside button', has_text='Take this level out').click()); check('a level can be taken out, and what was drawn stays', id() is None and len(pg.evaluate('QuantaEditor.world.world.levels')) == 3 and any(i['id'] == 'stop-4' for i in F()['items']), [changed(), id()])

def route(pg, port, check, args):
    """A route through the world, cut into levels."""
    at = open_editor(pg, port); wall, load, drag, click = mouse(pg, at); out = args.out; pg.on('dialog', lambda d: d.accept())
    W = lambda: pg.evaluate('QuantaEditor.world.world'); F = lambda: pg.evaluate('QuantaEditor.level.floors[0]'); key = lambda *k: [pg.keyboard.press(x) for x in k]; names = lambda: [l['name'] for l in W()['levels']]
    look = lambda x, y, s: pg.evaluate('([x, y, s]) => QuantaEditor.look(x, y, s)', [x, y, s]); props = lambda: pg.locator('#props').inner_text()
    pg.locator('#levels button', has_text='World').click(); look(100, -560, 3)
    # by hand, with no level in hand: two walls, a current, three chambers
    for pts in [[(160, -500), (120, -500), (120, -380)], [(126, -380), (126, -494), (160, -494)]]:
        key('w')
        for q in pts: click(*q); pg.wait_for_timeout(420)
        key('Enter')
    key('c')
    for q in [(123, -384), (123, -497), (156, -497)]: click(*q); pg.wait_for_timeout(420)
    key('Enter'); c = F()['currents'][-1]; check('a route is drawn in the world, with no level in hand', c['pts'] == [[123, -384], [123, -497], [156, -497]] and pg.evaluate('QuantaEditor.world.cur') is None, c)
    n = len(F()['walls']); key('k'); click(124, -440); check('a checkpoint on it cuts the tunnel', len(F()['walls']) == n + 2 and len([c for c in F()['currents'] if c['id'].startswith('current-')]) == 2 and pg.evaluate('QuantaEditor.sel.kind') == 'item', F()['currents'][-2:])
    key('k'); click(156, -497); cp = F()['items'][-1]; check('one at its end closes it', (cp['x'], cp['y'], cp['entries']) == (156, -497, [180]), cp); key('Escape')
    B = [b for b in pg.locator('#props .list button').all_inner_texts()]; check('the panel lists the stretches without a level', len(B) == 5 and sum('No level yet' in b for b in B) == 2, B); pg.screenshot(path=out + '-long-route.png')
    pg.locator('#props .list button', has_text='No level yet').first.click(); pg.locator('#props button', has_text='Make it a level').click(); l = W()['levels'][-1]; check('a stretch becomes a level: from the open to the first chamber', pg.evaluate('QuantaEditor.world.cur') == l['id'] and 'x' in l['from'] and l['to']['stop'].startswith('stop-') and l['play']['window'] >= 4, l)
    pg.locator('#levels button', has_text='World').click(); pg.locator('#props .list button', has_text='No level yet').first.click(); pg.locator('#props button', has_text='Make it a level').click(); m = W()['levels'][-1]; check('and the next one goes on from there', m['from']['stop'] == l['to']['stop'] and m['from']['way'] == 270 and m['to']['way'] == 180, m)
    pg.evaluate("QuantaEditor.sel = { kind: 'item', id: '%s' }" % l['to']['stop']); pg.locator('#props button', has_text='Black ground round it').click(); check('black ground comes on both sides of the chamber', len([i for i in F()['items'] if i['id'].startswith('ground-')]) == 2); pg.wait_for_timeout(400); pg.evaluate('QuantaEditor.sel = null'); pg.screenshot(path=out + '-stretch.png')
    check('its route is found, through the open gates', 'reaches' in pg.locator('#route').inner_text().lower() or pg.evaluate('QuantaEditor.route.ok'), pg.locator('#route').inner_text())
    # another route, out of the same chamber
    pg.locator('#levels button', has_text='World').click(); look(60, -560, 4); key('c')
    for q in [(123, -440), (90, -440), (90, -400)]: click(*q); pg.wait_for_timeout(420)
    key('Enter'); check('a current drawn out of a chamber opens an exit there', 180 in next(i for i in F()['items'] if i['id'] == l['to']['stop'])['entries'] and 'exit' in pg.locator('#note').inner_text(), pg.locator('#note').inner_text()); pg.screenshot(path=out + '-branch.png'); pg.wait_for_timeout(200)
    check('and is a stretch of its own', len(pg.evaluate('Quanta.levels.stretches(QuantaEditor.world.world)')) == 6); pg.click('#undo')
    # the world as a file, and back
    pg.locator('#levels button', has_text='World').click()
    with pg.expect_download() as d: pg.click('#export')
    was = names(); pg.click('#undo'); pg.set_input_files('#file', d.value.path()); pg.wait_for_timeout(300); check('the world exports as its file, and that file opens again', d.value.suggested_filename == 'world.json' and names() == was and pg.evaluate('QuantaEditor.world.on()'), names())
    # cut a level of the game in two
    pg.locator('#levels button', has_text='First light').click(); pg.wait_for_timeout(200); key('k'); click(16, -60); check('a checkpoint in a level makes two of it', names()[:3] == ['First light', 'First light 2', 'Slant'], names()); pg.screenshot(path=out + '-cut.png')
    pg.click('#undo'); check('and undo makes it one again', names()[:2] == ['First light', 'Slant'] and pg.evaluate('QuantaEditor.level.id') == 'first-light', names())
    pg.locator('#levels button', has_text='Slant').click(); pg.wait_for_timeout(200); key('k'); click(16, -150); check('where a flow crosses it says why it cannot', 'charge flow' in pg.locator('#note').inner_text(), pg.locator('#note').inner_text())


def editor(pg, port, check, args):
    at = open_editor(pg, port)
    pg.click('#open'); pg.locator('dialog button', has_text='The composed screen').click(); pg.wait_for_timeout(300); pg.screenshot(path=args.out + '-sample.png')
    n0 = pg.evaluate('QuantaEditor.level.floors[0].walls.length')
    pg.keyboard.press('w')
    for gx, gy in [(2, 44), (8, 44), (8, 52)]: pg.mouse.click(*at(gx, gy))
    pg.keyboard.press('Enter')
    n1 = pg.evaluate('QuantaEditor.level.floors[0].walls.length')
    pg.keyboard.press('f')
    for gx, gy in [(2, 42.6), (9.3, 42.6), (9.3, 50)]: pg.mouse.click(*at(gx, gy))
    pg.keyboard.press('Enter')
    pg.keyboard.press('p'); pg.mouse.click(*at(4, 48))
    info = pg.evaluate('(() => { const f = QuantaEditor.level.floors[0]; const fl = f.flows[f.flows.length - 1]; return { walls: f.walls.length, flows: f.flows.length, items: f.items.length, widths: fl.widths, findings: document.querySelectorAll("#findings .f").length }; })()')
    pg.screenshot(path=args.out + '-drawn.png')
    interactions(pg, at, check, args.out)
    print('walls', n0, '->', n1, '| after drawing:', info); check('drawing a wall adds one', n1 == n0 + 1)

def game(pg, port, check, args):
    # the game: a run through the first level, then the level that is open in the editor
    base = f'http://127.0.0.1:{port}/index.html'; pg.goto(base); pg.wait_for_function('window.QuantaGame'); pg.wait_for_timeout(500); pg.screenshot(path=args.out + '-title.png'); pg.keyboard.press(' '); check('it begins with a dive to the swarm, before the clock runs', pg.evaluate("QuantaGame.mode === 'dive' && QuantaGame.sim.t < 0"))
    pg.wait_for_function("QuantaGame.mode === 'play'", timeout=30000)
    pg.wait_for_function('QuantaGame.sim.t > 2.6', timeout=30000); pg.screenshot(path=args.out + '-ride.png'); pg.keyboard.press(' '); pg.wait_for_function('QuantaGame.sim.cy < -96', timeout=30000); pg.screenshot(path=args.out + '-game.png')
    pg.wait_for_function("QuantaGame.mode === 'done'", timeout=30000); check('pulled off as orange, on as blue: that wins', pg.evaluate('QuantaGame.sim.status') == 'won', pg.evaluate('[QuantaGame.sim.home, QuantaGame.sim.taken]'))
    n = pg.evaluate('QuantaGame.sim.home'); pg.wait_for_function("QuantaGame.mode === 'play' && !!QuantaGame.world.from", timeout=10000); check('the gate opens by itself, and those who arrived go on', pg.evaluate('QuantaGame.sim.parts.length') == n); check('the clock runs on, from a bar', pg.evaluate('QuantaGame.sim.began > 8 && Math.abs(QuantaGame.sim.began / 2.25 - Math.round(QuantaGame.sim.began / 2.25)) < 1e-6'), pg.evaluate('QuantaGame.sim.began')); pg.wait_for_timeout(250); pg.screenshot(path=args.out + '-next.png')
    pg.wait_for_function('QuantaGame.sim.cy < -146', timeout=30000); pg.keyboard.press(' '); pg.wait_for_function('QuantaGame.sim.cy < -186', timeout=30000); pg.keyboard.press(' '); pg.wait_for_function("QuantaGame.mode === 'done'", timeout=40000); check('blue, orange, blue: that wins the second level', pg.evaluate('QuantaGame.sim.status') == 'won', pg.evaluate('[QuantaGame.sim.home, QuantaGame.sim.taken]')); pg.screenshot(path=args.out + '-second.png')
    # the third: orange through the crossing, blue at the fork, then orange, blue, orange
    pg.wait_for_function("QuantaGame.mode === 'play' && QuantaGame.level.name === 'Junction'", timeout=10000)
    for where in ['s.cy < -236', 's.cy < -259', 's.cy < -303 && s.cx < 58', 's.cx < 26 && s.cy < -315', 's.cx < 26 && s.cy < -332.5']: pg.wait_for_function(f'(() => {{ const s = QuantaGame.sim; return {where}; }})()', timeout=30000); pg.keyboard.press(' ')
    pg.wait_for_function("QuantaGame.mode === 'done'", timeout=30000); check('past the fork and on: that wins the third level', pg.evaluate('QuantaGame.sim.status') == 'won', pg.evaluate('[QuantaGame.sim.home, QuantaGame.sim.taken]')); pg.screenshot(path=args.out + '-third.png')
    pg.goto(base); pg.wait_for_function('window.QuantaGame')
    # developer mode: the knobs work while you play, and closing it gives the game its values back
    val = lambda: pg.evaluate("[Quanta.sim.C.DECAY, Quanta.sim.C.CHARGE, QuantaGame.flows[0].pulse.off, QuantaGame.world.flows[0].pulse.off, QuantaGame.world.flows[0].speed]"); was = val()
    pg.keyboard.press('r'); pg.keyboard.press('d'); pg.locator('#dev button', has_text='Shorter, stronger').click(); check('a preset changes the game while it runs', val()[1] == 10 and pg.evaluate('QuantaGame.flows[0].pulse.on') == 7, val())
    pg.locator('#dev input[data-k=DECAY]').evaluate("(i) => { i.value = 1.5; i.dispatchEvent(new Event('input')); }"); check('so does a slider', val()[0] == 1.5, val());
    q0 = pg.evaluate('QuantaGame.sim.q'); pg.keyboard.press(' '); check('Space still changes sides', pg.evaluate('QuantaGame.sim.q') == -q0); pg.keyboard.press(' ')
    pg.locator('#dev button', has_text='Stop').click(); t0 = pg.evaluate('QuantaGame.sim.t'); pg.wait_for_timeout(200); check('time stops', pg.evaluate('QuantaGame.sim.t') == t0); pg.locator('#dev button', has_text='Normal').click()
    pg.wait_for_timeout(2500); pg.screenshot(path=args.out + '-dev.png'); pg.keyboard.press('d'); check('closed, your values stay, and it says so', val()[1] == 10 and not pg.locator('#dev').count() and pg.locator('button', has_text='Your own values').count() == 1, val())
    pg.keyboard.press('d'); pg.locator('#dev button', has_text='The game now').click(); pg.keyboard.press('d'); check('the game now gives its values back', val() == was and not pg.locator('button', has_text='Your own values').count(), val())
    pg.evaluate("async () => { const l = (await Quanta.levels.load())[0].level; l.name = 'Mine'; localStorage.setItem('quanta.grammar.level', JSON.stringify(l)); }"); pg.goto(base + '?play=1'); pg.wait_for_timeout(1500); check('the level from the editor plays', pg.evaluate("QuantaGame.mode === 'play' && QuantaGame.sim.t > 0.5"))
    # the window: behind time they get emptier and then go; who misses the fork begins again where the level began
    own = lambda i: (pg.evaluate("async (i) => localStorage.setItem('quanta.grammar.level', JSON.stringify((await Quanta.levels.load())[i].level))", i), pg.goto(base + '?play=1'), pg.wait_for_function("window.QuantaGame && QuantaGame.mode === 'play'"))
    own(2); pg.wait_for_function('QuantaGame.sim.cy < -236', timeout=30000); pg.keyboard.press(' '); pg.wait_for_function('QuantaGame.sim.back > 9', timeout=30000); pg.screenshot(path=args.out + '-back.png')
    pg.wait_for_function('QuantaGame.sim.rounds === 2', timeout=30000); check('past the fork the wrong way: back to the start, and a new window', pg.evaluate("QuantaGame.mode === 'play' && QuantaGame.sim.q === 1 && QuantaGame.sim.back === 0"))
    pg.wait_for_function('QuantaGame.sim.cy < -236', timeout=30000); pg.keyboard.press(' '); pg.evaluate('QuantaGame.sim.t0 -= 1.6'); pg.wait_for_timeout(300); check('late: they get emptier', pg.evaluate('Math.max(...QuantaGame.sim.parts.map((p) => p.risk))') > 0.2, pg.evaluate('QuantaGame.sim.parts.map((p) => p.risk)')); pg.screenshot(path=args.out + '-late.png')
    pg.evaluate('QuantaGame.sim.t0 -= 6'); pg.wait_for_function('QuantaGame.sim.late > 0', timeout=5000); pg.wait_for_timeout(60); pg.screenshot(path=args.out + '-nova.png')
    pg.wait_for_function("QuantaGame.mode === 'done'", timeout=30000); check('too late: that loses', pg.evaluate('QuantaGame.sim.status') == 'lost'); pg.wait_for_timeout(900); pg.screenshot(path=args.out + '-toolate.png')

def main():
    ap = argparse.ArgumentParser(); ap.add_argument('--out', default='/tmp/editor'); ap.add_argument('--part', choices=['editor', 'world', 'route', 'game'], help='one part only; without it all run, side by side'); args = ap.parse_args()
    if not args.part:
        runs = [subprocess.Popen([sys.executable, __file__, '--out', args.out, '--part', part], stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True) for part in ['editor', 'world', 'route', 'game']]
        for r in runs: print(r.communicate()[0], end='')
        sys.exit(max(abs(r.returncode) for r in runs))
    httpd = serve(); port = httpd.server_address[1]; errors = []; failed = []
    def check(what, good, got=None):
        print(('  ok   ' if good else '  FAIL ') + what + ('' if good else f' — got {got}')); good or failed.append(what)
    with sync_playwright() as p:
        exe = next((x for x in ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'] if os.path.exists(x)), None)
        b = p.chromium.launch(executable_path=exe) if exe else p.chromium.launch()
        pg = b.new_page(viewport={'width': 1400, 'height': 900})
        pg.on('pageerror', lambda e: errors.append(str(e)))
        pg.on('console', lambda m: m.type == 'error' and 'fonts.g' not in m.location.get('url', '') and errors.append(m.text))
        {'editor': editor, 'world': world, 'route': route, 'game': game}[args.part](pg, port, check, args)
        b.close()
    httpd.shutdown()
    if errors: print('PAGE ERRORS:\n' + '\n'.join(errors)); sys.exit(1)
    if failed: print(len(failed), 'FAILED'); sys.exit(1)
    print('ok, screenshots:', args.out + '-*.png')

if __name__ == '__main__':
    main()
