"""Verifica os créditos nos três ambientes autenticados, sem abrir contatos externos."""
import json
import re
from pathlib import Path

from playwright.sync_api import expect


CONTACT = json.loads((Path(__file__).resolve().parents[2] / 'backend/app/credits/contact.json').read_text(encoding='utf-8'))
TITLE = 'Sobre o sistema'


def check_login_without_credits(page):
    expect(page.get_by_role('button', name=TITLE, exact=True)).to_have_count(0)
    expect(page.locator('dialog.system-about')).to_have_count(0)
    expect(page.locator('body')).not_to_contain_text(CONTACT['email'])


def check_about_system(page, surface, output):
    trigger = page.locator('footer').get_by_role('button', name=TITLE, exact=True)
    dialog = page.get_by_role('dialog', name=TITLE, exact=True)
    close = dialog.get_by_role('button', name='Fechar', exact=True)
    expect(trigger).to_be_visible()
    expect(dialog).to_have_count(0)
    expect(page.get_by_text(CONTACT['email'], exact=True)).to_be_hidden()
    viewport = page.viewport_size
    positions = page.evaluate("""() => {
      const selectors = ['html', '.main-column', '.main-content', '.family-main', '.family-content'];
      return selectors.filter(s => document.querySelector(s)).map(s => [s, document.querySelector(s).scrollTop]);
    }""")
    try:
        for width, height in [(1440, 950), (390, 844), (320, 740)]:
            page.set_viewport_size({'width': width, 'height': height})
            trigger.scroll_into_view_if_needed()
            trigger.focus()
            page.keyboard.press('Enter')
            expect(dialog).to_be_visible()
            expect(dialog.locator('h2')).to_have_text(TITLE)
            expect(close).to_be_focused()
            expect(dialog).to_contain_text(CONTACT['name'])
            logo = dialog.get_by_alt_text(CONTACT['company'], exact=True)
            expect(logo).to_be_visible()
            assert logo.evaluate("""async img => {
              await img.decode();
              return img.naturalWidth > 0 && new URL(img.currentSrc).origin === location.origin;
            }"""), surface
            email = dialog.get_by_role('link', name=CONTACT['email'], exact=True)
            expect(email).to_have_attribute('href', 'mailto:' + CONTACT['email'])
            page.keyboard.press('Tab')
            expect(email).to_be_focused()
            for phone in CONTACT['phones']:
                number = re.sub(r'\D', '', phone)
                call = dialog.get_by_role('link', name=phone, exact=True)
                chat = dialog.get_by_role('link', name='WhatsApp ' + phone, exact=True)
                expect(call).to_have_attribute('href', 'tel:+' + number)
                expect(chat).to_have_attribute('href', 'https://wa.me/' + number)
                expect(chat).to_have_attribute('rel', re.compile(r'\bnoopener\b'))
            fits = dialog.evaluate("""async el => {
              await document.fonts.ready;
              const box = el.getBoundingClientRect();
              return el.matches(':modal') && box.left >= -1 && box.top >= -1 &&
                box.right <= innerWidth + 1 && box.bottom <= innerHeight + 1 &&
                [el, ...el.querySelectorAll('section, .system-about-contact')].every(container =>
                  container.scrollWidth <= container.clientWidth + 1) &&
                [...el.querySelectorAll('a,button,img')].every(control => {
                  const r = control.getBoundingClientRect();
                  return r.left >= box.left - 1 && r.right <= box.right + 1 &&
                    r.width > 0 && r.height > 0 && control.scrollWidth <= control.clientWidth + 1;
                });
            }""")
            assert fits, (surface, width, 'Conteúdo do diálogo fora da área visível')
            page.screenshot(path=str(output / f'creditos-{surface}-{width}.png'), animations='disabled')
            if width == 390:
                close.click()
            else:
                page.keyboard.press('Escape')
            expect(dialog).to_have_count(0)
            expect(trigger).to_be_focused()
    finally:
        page.set_viewport_size(viewport)
        page.evaluate("""positions => {
          for (const [selector, top] of positions)
            document.querySelector(selector)?.scrollTo({top, behavior: 'instant'});
        }""", positions)
