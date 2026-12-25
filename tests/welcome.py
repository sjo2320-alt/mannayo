"""Run locally with Playwright, Chromium and the standard library."""
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from tempfile import TemporaryDirectory
from shutil import copyfile
from functools import partial
from playwright.sync_api import sync_playwright

class Handler(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass

def check(browser, url, choice):
    page = browser.new_page(viewport={'width': 360, 'height': 640})
    page.set_default_timeout(6000)
    page.goto(url + ('#p=example12345' if choice == 'invite-link' else ''))
    page.get_by_label('닉네임', exact=True).fill('테스트')
    page.locator('input[type=number]').fill('25')
    page.get_by_text('동네로 들어가기').click()
    if choice == 'invite-link':
        page.wait_for_function('window.MannayoNet?.code === "example12345"')
        assert not page.locator('dialog').is_visible()
    else:
        page.locator('.welcome').wait_for()
        assert page.locator('dialog').evaluate('e=>e.scrollWidth<=e.clientWidth')
        assert page.evaluate('document.documentElement.scrollWidth<=360')
        for _ in range(choice):
            page.keyboard.press('Tab')
        assert page.locator('.welcome button').nth(choice).evaluate('e=>e===document.activeElement')
        page.keyboard.press('Enter')
        if choice == 0:
            page.get_by_text('광장 만들기', exact=True).wait_for()
        elif choice == 1:
            page.get_by_text('작업실 만들기', exact=True).wait_for()
        elif choice == 2:
            page.wait_for_function('MannayoGame.debug.me.x > 28*32', timeout=15000)
        else:
            assert not page.locator('dialog').is_visible()
        page.reload()
        page.locator('#world').wait_for()
        assert not page.locator('.welcome').count()
    page.close()
    print('PASS',choice)

with TemporaryDirectory() as root, sync_playwright() as pw:
    for name in ['index.html','app.css','app.js','domain.js','map.js','game.js','net.js','usage.js']:
        src = Path(__file__).resolve().parents[1] / name
        if src.exists():
            copyfile(src, Path(root) / name)
    with ThreadingHTTPServer(('127.0.0.1',0),partial(Handler,directory=root)) as server:
        Thread(target=server.serve_forever,daemon=True).start()
        browser=pw.chromium.launch(executable_path='/usr/bin/chromium')
        for option in [0,1,2,3,'invite-link']:
            check(browser, f'http://127.0.0.1:{server.server_port}/', option)
        browser.close()
        server.shutdown()
