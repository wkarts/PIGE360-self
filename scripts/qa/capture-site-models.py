#!/usr/bin/env python3
"""Capture actual home and internal pages through real menus, using fictional fixtures."""
import argparse
from functools import partial
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
from io import BytesIO
import json
import os
from PIL import Image
from pathlib import Path
import subprocess
import sys
import tempfile
from threading import Thread
from playwright.sync_api import sync_playwright

ROOT=Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / 'backend'))

class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self,*args):pass

def inspect_page(page,theme,width,slug,output):
    page.evaluate('document.fonts.ready')
    page.locator('img').evaluate_all("images=>Promise.all(images.map(image=>{image.loading='eager';return image.decode()}))")
    name=f'{theme}-{slug+"-" if slug else ""}{width}'
    page.screenshot(path=str(output/(name+'.png')),full_page=True)
    assert page.locator('.demonstration-banner').count()==0
    assert page.locator('.composition-v2').count()==1
    assert page.evaluate('document.documentElement.scrollWidth<=window.innerWidth'),name+': horizontal overflow'
    assert page.locator('.items-grid .items-grid').count()==0,name+': nested content grid'
    geometry=page.evaluate("""() => [...document.querySelectorAll('.content-section')].flatMap(section=>{
        const grid=section.querySelector('.section-inner > .items-grid');
        if(!grid || !grid.getBoundingClientRect().width)return [];
        return [{section:section.className,width:grid.getBoundingClientRect().width,
            available:grid.parentElement.getBoundingClientRect().width,
            cards:[...grid.children].filter(x=>x.matches('.content-item')).map(x=>x.getBoundingClientRect().width)}];
    })""")
    for group in geometry:
        split=theme=='culture' and 'section-steps' in group['section'] and width>760
        dates='layout-dates' in group['section'] and width>1100
        minimum=.40 if split else .65 if dates else .95
        assert group['width']>=minimum*group['available'],f'{name}: collapsed grid {group}'
        if width>=768:assert all(card>=120 for card in group['cards']),f'{name}: unreadably narrow cards {group}'
    secondary_text=page.evaluate("""() => [...document.querySelectorAll(
        '.composition-secondary .item-copy, .magazine-secondary .story h3'
    )].map(node=>({width:node.getBoundingClientRect().width,text:node.textContent.trim()}))""")
    if width==768:
        if theme=='campus' and not slug:
            assert len(secondary_text)>=2,f'{name}: missing secondary story geometry'
        assert all(column['width']>=180 for column in secondary_text),f'{name}: unreadably narrow secondary text {secondary_text}'
    assert page.locator('.school-footer .footer-location address').inner_text().startswith('Rua das Letras, 120')
    assert page.locator('.footer-map').get_attribute('href').startswith('https://www.google.com/maps/search/?')
    assert page.locator('.footer-document').count() == int(theme=='almanaque')
    footer=page.locator('.site-footer').bounding_box()
    assert footer and footer['height']<=350,f'{name}: oversized fixture footer {footer}'
    assert footer['y']+footer['height']>=page.viewport_size['height']-1,f'{name}: blank canvas below footer'
    credits = page.locator('.school-footer .developer-credits')
    summary = credits.locator('summary')
    assert summary.is_visible() and not credits.locator('.credit-panel').is_visible()
    if not slug:
        summary.press('Enter')
        assert credits.locator('.credit-panel').is_visible()
        assert credits.locator('a[href^="https://wa.me/"]').count() == 2
        assert page.evaluate('document.documentElement.scrollWidth<=window.innerWidth'),name+': credits overflow'
        summary.press('Space')
        assert not credits.locator('.credit-panel').is_visible()
        page.evaluate('window.scrollTo({top:0,behavior:"instant"})')
    if slug:
        assert page.locator('.is-internal').count()==1
        assert page.locator('.hero-gallery').count()==0,name+': repeated home mosaic'
    else:
        if theme == 'asas':
            position = page.locator('.asas-cover .hero-photo').evaluate('(img) => getComputedStyle(img).objectPosition')
            assert position == ('76% 50%' if width <= 700 else '64% 44%' if width <= 920 else '69% 45%')
        count = page.locator('.content-section').count()
        if theme in {'asas','patio','farol','travessia','almanaque','mosaico'}:
            assert count == (5 if theme=='asas' else 4), name
            assert page.locator('.section-news,.section-agenda,.section-cta').count() == 3
        else:
            assert count<=2,name+': home is not a summary'
    return {'theme':theme,'route':'/'+slug,'width':width,'images':page.locator('img').count(),
            'height':page.evaluate('document.documentElement.scrollHeight'),'footer_height':footer['height'],'geometry':geometry,'secondary_text':secondary_text}

def check_photo_focus(page, theme):
    """Confere a posição efetiva no Chromium, inclusive quando uma URL ocupa mais de uma posição."""
    from app.website_models import ASSET_ROOT, current_model
    from app.website_render import render

    website = current_model(theme)['website']
    design = website['design']
    photos = [design['hero_image'], *design['hero_gallery']]
    for section in design['sections']:
        photos.extend(item['image'] for item in section.get('items', []) if item.get('image'))
    expected = {}
    for index, photo in enumerate(photos):
        x, y = index * 13, 100 - index * 11
        if theme == 'asas' and index == 0:
            # Mesmo nome de arquivo e mesmo foco do exemplo, mas fotografia externa da escola.
            photo['url'] = 'https://fotos.example.test/aviao.jpg'
            x, y = 69, 45
        photo.update(alt=f'Foto {index}', focal_x=x, focal_y=y)
        expected[photo['alt']] = f'{x}% {y}%'
    # A fotografia externa é simulada com um arquivo local em todos os enquadramentos.
    page.route('**/*', lambda route: route.fulfill(path=ASSET_ROOT / 'garden.jpg')
               if route.request.resource_type == 'image' else route.abort())
    page.set_content(render(dict(school={'name': 'Escola Horizonte'}, website=website, identity={}, posts=[])))
    for width in (320, 390, 768, 1440):
        page.set_viewport_size({'width': width, 'height': 900})
        results = page.locator('img.photo').evaluate_all("""images => images.map(i =>
          [i.alt, getComputedStyle(i).objectPosition, getComputedStyle(i).objectFit])""")
        actual = {label: pos for label, pos, _ in results if label}
        assert actual == expected, (theme, width, actual, expected)
        assert all(fit == 'cover' for _, _, fit in results), (theme, width, results)
        if theme == 'travessia':
            assert [pos for label, pos, _ in results if not label] == list(expected.values())[:3]


def capture_thumbnail(browser, base, target):
    page = browser.new_page(viewport={'width': 1280, 'height': 800}, device_scale_factor=1)
    try:
        page.emulate_media(reduced_motion='reduce')
        response = page.goto(base, wait_until='load')
        assert response.ok
        page.evaluate('document.fonts.ready')
        page.locator('img').evaluate_all("images => Promise.all(images.map(img => {img.loading='eager'; return img.decode()}))")
        with Image.open(BytesIO(page.screenshot())) as screenshot:
            screenshot.resize((512, 320), Image.Resampling.LANCZOS).save(target, 'WEBP', quality=84)
    finally:
        page.close()


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--output',type=Path,default=ROOT/'ci-evidence/site-models')
    parser.add_argument('--thumbnails-only', action='store_true', help='Write a small WebP of each model home for the editor catalog.')
    args=parser.parse_args();args.output.mkdir(parents=True,exist_ok=True)
    results=[]
    with tempfile.TemporaryDirectory(prefix='pige-model-fixtures-') as temporary:
        fixtures=Path(temporary)
        subprocess.run([sys.executable,str(ROOT/'scripts/qa/render-site-models.py'),str(fixtures)],check=True)
        manifest=json.loads((fixtures/'manifest.json').read_text())
        with sync_playwright() as pw:
            browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH') or None)
            try:
                for model in manifest:
                    theme=model['theme'];server=ThreadingHTTPServer(('127.0.0.1',0),partial(QuietHandler,directory=str(fixtures/theme)))
                    thread=Thread(target=server.serve_forever,daemon=True);thread.start()
                    base=f'http://127.0.0.1:{server.server_port}'
                    try:
                        if args.thumbnails_only:
                            capture_thumbnail(browser, base, args.output / (theme + '.webp'))
                            continue
                        for width in [320,390,768,1440]:
                            page=browser.new_page(viewport={'width':width,'height':1000},device_scale_factor=1)
                            errors=[];page.on('pageerror',lambda error:errors.append(str(error)))
                            response=page.goto(base+'/',wait_until='load');assert response.status==200
                            results.append(inspect_page(page,theme,width,'',args.output))
                            if width<761:
                                toggle=page.locator('.mobile-menu summary');toggle.click()
                                assert page.locator('.mobile-menu').get_attribute('open') is not None
                                page.screenshot(path=str(args.output/f'{theme}-{width}-menu.png'))
                                toggle.click()
                            if width in (390,1440):
                                for route in model['routes'][1:]:
                                    page.goto(base+'/',wait_until='load')
                                    if width<761:page.locator('.mobile-menu summary').click()
                                    nav='.mobile-menu' if width<761 else '.desktop-nav'
                                    link=page.locator(f'{nav} a[href="/{route["slug"]}"]')
                                    if theme in {'asas','patio','farol','travessia','almanaque','mosaico'} and not link.count():
                                        # Details such as stage pages are reached via their
                                        # section link rather than the primary navigation.
                                        if width<761:page.locator('.mobile-menu summary').click()
                                        link=page.locator(f'a[href="/{route["slug"]}"]')
                                        if route['slug']=='matriculas':
                                            assert page.locator('.admission-button').count()
                                            page.goto(base+'/matriculas/')
                                        else:
                                            assert link.count(),route
                                            if theme=='travessia':
                                                link=link.filter(visible=True)
                                            if theme=='asas' and not link.first.is_visible():
                                                panel=link.first.locator('xpath=ancestor::div[contains(@class,"asas-panel")]')
                                                page.locator(f'label:has([aria-controls="{panel.get_attribute("id")}"])').click()
                                            link.first.click()
                                    else:
                                        link.click()
                                    page.wait_for_url(base+'/'+route['slug']+'/')
                                    assert page.locator('h1').inner_text()==route['title']
                                    results.append(inspect_page(page,theme,width,route['slug'],args.output))
                                    page.reload(wait_until='load')
                                    assert page.locator('h1').inner_text()==route['title']
                                    # Every configured local destination resolves; no dead card/CTA or missing anchor.
                                    for href in set(page.locator('a[href]').evaluate_all('nodes=>nodes.map(node=>node.getAttribute("href"))')):
                                        if href.startswith('/'):
                                            assert page.request.get(base+href.split('#')[0]).status==200,(theme,route['slug'],href)
                                        elif href.startswith('#'):
                                            assert page.locator('[id="'+href[1:]+'"]').count()==1,(theme,route['slug'],href)
                                    if width<761:page.locator('.mobile-menu summary').click()
                                    page.locator(f'{nav} a[href="/"]').click()
                                    page.wait_for_url(base+'/')
                                    assert ' '.join(page.locator('h1').text_content().split())==model['routes'][0]['title']
                                    assert page.locator(f'{nav} a[aria-current="page"]').get_attribute('href')=='/'
                            if width == 1440:
                                check_photo_focus(page, theme)
                            assert not errors,errors
                            page.close()
                    finally:server.shutdown();server.server_close();thread.join()
            finally:browser.close()
    if args.thumbnails_only:
        print(f'{len(manifest)} catalog thumbnails captured.')
        return
    (args.output/'measurements.json').write_text(json.dumps(results,indent=2))
    print(f'{len(manifest)} models and their internal pages checked in Chromium.')

if __name__=='__main__':main()
