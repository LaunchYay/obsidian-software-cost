"""Uses the plugin in a real Obsidian and keeps pictures: python tests/real.py OBSIDIAN_BINARY"""
import json, os, pathlib, re, shutil, subprocess, sys, tempfile, time
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).parent.parent
work = pathlib.Path(tempfile.mkdtemp())
vault = work / 'vault'
own = vault / '.obsidian/plugins/software-cost'
own.mkdir(parents=True)
for f in ('main.js', 'manifest.json', 'styles.css'):
    shutil.copy(ROOT / f, own)
(vault / '.obsidian/community-plugins.json').write_text('["software-cost"]')
NOTE = 'What we pay for, and what it would cost us today.\n\n```software-cost\npeople: 5\n- Calendly\n- Pipedrive\n- Zoho Books: 1\n- Zoho\n- No Such Tool\n```\n'
(vault / 'Our tools.md').write_text(NOTE)
(vault / 'Empty.md').write_text('')
config = work / 'config'
(config / 'obsidian').mkdir(parents=True)
(config / 'obsidian/obsidian.json').write_text(json.dumps({'vaults': {'a1b2c3d4e5f60718': {'path': str(vault), 'ts': 1, 'open': True}}}))
app = subprocess.Popen([sys.argv[1], '--no-sandbox', '--remote-debugging-port=9222'], env=dict(os.environ, XDG_CONFIG_HOME=str(config)))
out = ROOT / 'shots'
out.mkdir(exist_ok=True)
try:
    with sync_playwright() as pw:
        for _ in range(40):
            try:
                browser = pw.chromium.connect_over_cdp('http://127.0.0.1:9222')
                break
            except Exception:
                time.sleep(1)
        page = next(p for p in browser.contexts[0].pages if 'obsidian' in p.url)
        errors = []
        page.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.wait_for_function('window.app && app.workspace && app.workspace.layoutReady', timeout=60000)
        page.evaluate("async () => { await app.plugins.setEnable(true); await app.plugins.enablePlugin('software-cost'); }")
        page.wait_for_timeout(1500)
        page.keyboard.press('Escape')
        assert page.evaluate("!!app.plugins.plugins['software-cost']"), 'plugin is not on'

        def read(name, mode):
            page.evaluate("async ([n, m]) => { const f = app.vault.getAbstractFileByPath(n); const l = app.workspace.getLeaf(false); await l.openFile(f); await l.setViewState({type: 'markdown', state: {file: n, mode: m, source: false}}); }", [name, mode])
            page.wait_for_timeout(1500)

        def block():
            return page.locator('.workspace-leaf.mod-active .software-cost:visible').first

        read('Our tools.md', 'preview')
        before = block().inner_text()
        print(before)
        assert before.count('Not looked up yet') == 5 and 'Look up prices' in before
        page.screenshot(path=str(out / '1-before.png'))
        block().locator('button').click()
        block().locator('button', has_text='Look up again').wait_for(timeout=60000)
        after = block().inner_text()
        print(after)
        assert 'Write which one: Bigin' in after and 'We have no price for this one' in after and re.search(r'Together \$[\d,.]+ a month', after) and 'without 2 of 5' in after
        links = block().locator('a').evaluate_all('l => l.map(a => a.href)')
        assert any(l.startswith('https://skiptherest.com/tools/') for l in links) and any('skiptherest' not in l for l in links), links
        page.screenshot(path=str(out / '2-after.png'))

        # Turned off and on: the answers are still there, and nothing is asked again.
        asked = []
        page.on('request', lambda r: asked.append(r.url) if 'skiptherest' in r.url else None)
        page.evaluate("async () => { await app.plugins.disablePlugin('software-cost'); await app.plugins.enablePlugin('software-cost'); }")
        read('Empty.md', 'source')
        read('Our tools.md', 'preview')
        assert 'Together' in block().inner_text() and not asked

        # Edited in live preview, and with a new number of people.
        read('Our tools.md', 'source')
        assert 'Together' in block().inner_text()
        page.evaluate("async () => { const f = app.vault.getAbstractFileByPath('Our tools.md'); await app.vault.process(f, t => t.replace('people: 5', 'people: 12')); }")
        page.wait_for_timeout(1500)
        assert 'Not looked up yet' in block().inner_text()
        assert block().inner_text().count('12') >= 4

        page.evaluate("async () => { const f = app.vault.getAbstractFileByPath('Our tools.md'); await app.vault.process(f, t => t.replace('people: 12', 'people: 5')); }")

        read('Empty.md', 'source')
        page.locator('.workspace-leaf.mod-active .cm-content').click()
        page.evaluate("app.commands.executeCommandById('software-cost:insert-list')")
        page.wait_for_timeout(1000)
        text = page.evaluate("app.workspace.activeEditor.editor.getValue()")
        assert text.startswith('```software-cost\npeople: 5\n- Calendly'), text

        page.evaluate("app.changeTheme ? app.changeTheme('obsidian') : app.setTheme('obsidian')")
        read('Our tools.md', 'preview')
        page.screenshot(path=str(out / '3-dark.png'))
        ours = [e for e in errors if 'software-cost' in e]
        print('errors', errors[:5])
        assert not ours, ours
        page.evaluate('app.emulateMobile(true)')
        page.wait_for_timeout(5000)
        page = next(p for p in browser.contexts[0].pages if 'obsidian' in p.url)
        page.set_viewport_size({'width': 390, 'height': 780})
        page.wait_for_function('window.app && app.workspace && app.workspace.layoutReady', timeout=60000)
        read('Our tools.md', 'preview')
        assert 'Together' in block().inner_text()
        page.screenshot(path=str(out / '4-phone.png'))
        print('all fine')
finally:
    app.kill()
