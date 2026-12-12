"""Rodapé das composições atuais. A localização é um link, sem mapa incorporado."""
import re
from urllib.parse import urlencode

from . import developer_credits as credits
from .website_render import escape, paragraphs, LINK_ARROW


def map_url(address):
    address = (address or '').strip()
    if not address:
        return ''
    return 'https://www.google.com/maps/search/?' + urlencode({'api': 1, 'query': address})


def _icon(path):
    return (f'<svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18" fill="none" '
            f'stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">'
            f'<path d="{path}"/></svg>')


PIN = _icon('M12 22S4 14 4 10a8 8 0 1 1 16 0c0 4-8 12-8 12ZM15 10a3 3 0 1 1-6 0 3 3 0 0 1 6 0')
PHONE = _icon('M6 3H4a2 2 0 0 0-2 2c0 9 8 17 17 17a2 2 0 0 0 2-2v-3l-5-2-2 2a17 17 0 0 1-7-7l2-2-2-5Z')
EMAIL = _icon('M2 5h20v14H2ZM2 6l10 7L22 6')


def _channels(school):
    phone = (school.get('phone') or '').strip()
    email = (school.get('email') or '').strip()
    links = []
    if phone:
        number = re.sub(r'[().\s-]', '', phone)
        text = PHONE + escape(phone)
        links.append(f'<a href="tel:{number}">{text}</a>' if re.fullmatch(r'\+?[0-9]{3,15}', number)
                     else f'<span>{text}</span>')
    if email:
        text = EMAIL + escape(email)
        links.append(f'<a href="mailto:{escape(email)}">{text}</a>'
                     if re.fullmatch(r'[\w.+-]+@[\w.-]+', email) else f'<span>{text}</span>')
    if not links:
        return ''
    return ('<div class="footer-channels"><p class="footer-label">Secretaria</p>'
            f'<address>{"".join(links)}</address></div>')


def _developer_credits():
    """Keep authorship separate from the school's own contact channels."""
    brand = (f'<img loading="lazy" decoding="async" src="{escape(credits.LOGO)}" '
             f'width="1200" height="251" alt="{escape(credits.COMPANY)}">'
             if credits.LOGO else escape(credits.COMPANY))
    contacts = ''.join(
        f'<div class="credit-phone">'
        f'<a href="tel:+{digits}" aria-label="Ligar para {label}">{PHONE}{label}</a>'
        f'<a href="https://wa.me/{digits}" target="_blank" rel="noopener noreferrer" '
        f'aria-label="WhatsApp de {escape(credits.NAME)} em {label}">WhatsApp{LINK_ARROW}</a></div>'
        for digits, label in credits.PHONES
    )
    return f'''<details class="developer-credits">
      <summary><span>Análise e desenvolvimento</span></summary>
      <div class="credit-panel">
        <div class="credit-brand">{brand}</div>
        <div class="credit-author">
          <strong>{escape(credits.NAME)}</strong>
          <a href="mailto:{escape(credits.EMAIL)}">{EMAIL}{escape(credits.EMAIL)}</a>
        </div>
        <div>{contacts}</div>
      </div>
    </details>'''


def render_footer(school, design, name, logo, navigation, extra_action, top_target):
    address = (school.get('address') or '').strip()
    location = ''
    if address:
        location = (f'<div class="footer-location"><p class="footer-label">{PIN}Onde estamos</p>'
                    f'<address>{escape(address)}</address>'
                    f'<a class="footer-map" href="{escape(map_url(address))}" target="_blank" '
                    f'rel="noopener noreferrer">Ver no mapa{LINK_ARROW}</a></div>')
    cnpj = school.get('cnpj') if design.get('show_cnpj') is True else ''
    document = f'<p class="footer-document">CNPJ {escape(cnpj)}</p>' if cnpj else ''
    return f'''<footer id="contato" class="site-footer footer-compact school-footer">
      <div class="container">
        <div class="footer-directory">
          <div class="footer-school">
            <div class="footer-brand">{logo}<strong>{escape(name)}</strong></div>
            {paragraphs(design.get("footer_text"))}{document}
          </div>
          {location}{_channels(school)}
        </div>
        <div class="footer-base">
          <nav aria-label="Navegação do rodapé">{navigation}{extra_action}</nav>
          <a class="footer-link" href="{top_target}">Voltar ao início ↑</a>
          {_developer_credits()}
        </div>
      </div>
    </footer>'''
