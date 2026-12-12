"""Almanaque. Capa de jornal com chamadas para os cadernos da edição."""
from datetime import datetime
from zoneinfo import ZoneInfo


def _edition(site, design):
    # O site é uma edição dinâmica. O dia de leitura não é a data de uma notícia.
    label = '<small>Edição especial</small>'
    if site.get('public_url') and not design.get('demonstration'):
        today = datetime.now(ZoneInfo('America/Bahia')).date()
        months = ('janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho',
                  'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro')
        label = f'<time datetime="{today.isoformat()}">{today.day} de {months[today.month - 1]} de {today.year}</time>'
    return f'<div class="alm-edition"><span>Almanaque</span>{label}</div>'


def _caption(image, design, escape):
    value = image.get('caption')
    if value and value != design.get('hero_caption'):
        return f'<figcaption>{escape(value)}</figcaption>'
    return ''


def _highlights(design, escape, picture):
    from .website_render import action

    # Nunca vincular pela posição. A escola pode reordenar a galeria ou renomear páginas.
    section = next((s for s in (design.get('sections') or [])[:20] if isinstance(s, dict)
                    and s.get('visible', True) and s.get('kind') == 'cards' and s.get('id') == 'cadernos'), {})
    by_photo = {}
    for item in (section.get('items') or [])[:12]:
        if isinstance(item, dict) and isinstance(item.get('image'), dict):
            url = item['image'].get('url')
            if isinstance(url, str):
                by_photo.setdefault(url, []).append(item)

    tiles = []
    for image in (design.get('hero_gallery') or [])[:3]:
        media = picture(image, 'alm-thumbnail', eager=True)
        if not media:
            continue
        matches = by_photo.get(image['url'], [])
        item = matches[0] if len(matches) == 1 else {}
        topic = f'<p class="eyebrow">{escape(item["eyebrow"])}</p>' if item.get('eyebrow') else ''
        title = item.get('title')
        link = item.get('action')
        text = action({**link, 'label': title}, 'alm-link') if title and isinstance(link, dict) else ''
        heading = f'<h2>{text or escape(title)}</h2>' if title else ''
        caption = _caption(image, design, escape)
        tiles.append(f'<article><figure>{media}{caption}</figure>{topic}{heading}</article>')
    return f'<aside class="alm-side" aria-label="Nesta edição">{"".join(tiles)}</aside>' if tiles else ''


def render_cover(site, design, hero_image, cover_actions, escape, paragraphs, picture):
    headline = str(site.get('headline') or '')
    title = escape(headline)
    if headline in ('A escola encontra seu ritmo', 'A escola encontra seu ritmo.'):
        title = 'A escola encontra <em>seu ritmo</em>' + ('.' if headline.endswith('.') else '')
    title_class = 'alm-title alm-long-title' if len(headline) > 42 else 'alm-title'
    eyebrow = f'<p class="eyebrow">{escape(design["eyebrow"])}</p>' if design.get('eyebrow') else ''
    intro = paragraphs(site.get('introduction'), 'lead')
    links = f'<div class="actions">{cover_actions}</div>' if cover_actions else ''
    photo = ''
    if hero_image:
        caption = _caption(design.get('hero_image') or {}, design, escape)
        photo = f'<figure class="alm-photo"><div>{hero_image}</div>{caption}</figure>'
    highlights = _highlights(design, escape, picture)
    return (f'<section class="almanaque-cover container"><div class="alm-front">'
            f'<div class="hero-copy"><div class="{title_class}">{eyebrow}<h1>{title}</h1></div>'
            f'<div class="alm-intro">{intro}{links}</div></div>{photo}{highlights}</div>'
            f'{_edition(site, design)}</section>')
