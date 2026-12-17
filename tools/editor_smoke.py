#!/usr/bin/env python3
"""Headless smoke test for editor.html: loads the sample, draws a wall and a flow, places a pipe, and saves screenshots.

Usage: python3 tools/editor_smoke.py [--out /tmp/editor]   (needs: pip install playwright; a Chrome or Chromium)
It serves the repo on a free local port, so no server needs to be running. Exit code 1 on a page error.
"""
import argparse, contextlib, http.server, os, socketserver, sys, threading
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

def serve():
    class Quiet(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a): pass
    handler = lambda *a, **k: Quiet(*a, directory=ROOT, **k)
    httpd = socketserver.TCPServer(('127.0.0.1', 0), handler)
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    return httpd

def main():
    ap = argparse.ArgumentParser(); ap.add_argument('--out', default='/tmp/editor'); args = ap.parse_args()
    httpd = serve(); port = httpd.server_address[1]; errors = []
    with sync_playwright() as p:
        exe = next((x for x in ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'] if os.path.exists(x)), None)
        b = p.chromium.launch(executable_path=exe) if exe else p.chromium.launch()
        pg = b.new_page(viewport={'width': 1400, 'height': 900})
        pg.on('pageerror', lambda e: errors.append(str(e)))
        pg.on('console', lambda m: m.type == 'error' and errors.append(m.text))
        pg.goto(f'http://127.0.0.1:{port}/editor.html'); pg.evaluate('localStorage.clear()'); pg.reload(); pg.wait_for_timeout(400)
        pg.screenshot(path=args.out + '-sample.png')
        box = pg.locator('#cv').bounding_box()
        def at(gx, gy):  # grid units → page pixels, from the editor's own view
            v = pg.evaluate('(() => { const vb = document.getElementById("cv").viewBox.baseVal; return [vb.x, vb.y, vb.width]; })()')
            s = box['width'] / v[2]; return box['x'] + (gx - v[0]) * s, box['y'] + (gy - v[1]) * s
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
        b.close()
    httpd.shutdown()
    print('walls', n0, '->', n1, '| after drawing:', info)
    if errors: print('PAGE ERRORS:\n' + '\n'.join(errors)); sys.exit(1)
    if n1 != n0 + 1: print('FAIL: drawing a wall did not add one'); sys.exit(1)
    print('ok, screenshots:', args.out + '-sample.png', args.out + '-drawn.png')

if __name__ == '__main__':
    main()
