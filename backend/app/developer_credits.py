"""Contatos públicos do desenvolvedor, separados da identidade da instituição."""
import json
import re
from pathlib import Path

_CONTACT = json.loads((Path(__file__).with_name('credits') / 'contact.json').read_text(encoding='utf-8'))
NAME = _CONTACT['name']
COMPANY = _CONTACT['company']
EMAIL = _CONTACT['email']
PHONES = tuple((re.sub(r'\D', '', phone), phone) for phone in _CONTACT['phones'])
LOGO = '/api/v1/public/website/credits/wwsoftwares.webp'
ICON = '/api/v1/public/website/credits/ww.png'
