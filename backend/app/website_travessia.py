"""Travessia: the opening scene and two chapters from the school's published routes."""

from .website_render import action


def _chapters(site, design, hero_image, cover_actions, picture):
    """A missing route or a hidden section never contributes a chapter."""
    section = next((row for row in (design.get('sections') or [])[:20]
                    if isinstance(row, dict) and row.get('id') == 'percursos'
                    and row.get('kind') == 'cards' and row.get('visible', True)), {})
    items = section.get('items') or []
    first = items[0] if items and isinstance(items[0], dict) else {}
    yield (site.get('headline'), site.get('introduction'), first.get('eyebrow') or first.get('title'),
           design.get('hero_image'), hero_image, cover_actions)

    gallery = design.get('hero_gallery') or []
    for index, item in enumerate(items[1:3]):
        if not isinstance(item, dict) or not item.get('title'):
            continue
        image = gallery[index] if index < len(gallery) else None
        media = picture(image, 'hero-photo')
        if not media:
            image = item.get('image')
            media = picture(image, 'hero-photo')
        if media:
            primary = item.get('action')
            secondary = design.get('secondary_action')
            links = action(primary, 'button')
            if isinstance(secondary, dict) and (not links or primary.get('url') != secondary.get('url')):
                links += action(secondary, 'button secondary')
            yield (item['title'], item.get('text'), item.get('eyebrow') or item['title'],
                   image, media, links)


def render_cover(site, design, hero_image, cover_actions, escape, paragraphs, picture):
    """A native radio group changes image, copy and destination together."""
    chapters = list(_chapters(site, design, hero_image, cover_actions, picture))
    scenes = []
    for number, (title, intro, label, image, media, links) in enumerate(chapters, 1):
        ident = f'travessia.cena.{number}'
        if len(chapters) > 1:
            thumbnail = picture({**image, 'alt': ''}, 'travessia-miniatura') if media else ''
            selected = ' checked' if number == 1 else ''
            scenes.append(
                f'<label><input type="radio" name="travessia" value="{number}" aria-controls="{ident}"{selected}>'
                f'{thumbnail}<span class="travessia-numero">{number:02}</span>'
                f'<span class="travessia-nome">{escape(label or "Abertura")}</span></label>'
            )
        tag = 'h1' if number == 1 else 'h2'
        eyebrow = design.get('eyebrow') if number == 1 else label if label != title else ''
        kicker = f'<p class="eyebrow">{escape(eyebrow)}</p>' if eyebrow else ''
        caption = image.get('caption') if media else ''
        credit = (f'<p class="travessia-legenda">{escape(caption)}</p>'
                  if caption and caption != design.get('hero_caption') else '')
        actions = f'<div class="actions">{links}</div>' if links else ''
        scenes.append(
            f'<div class="travessia-cena" id="{ident}">'
            f'<div class="travessia-paisagem">{media}</div>'
            f'<div class="hero-copy">{kicker}<{tag}>{escape(title)}</{tag}>'
            f'{paragraphs(intro, "lead")}{actions}{credit}</div></div>'
        )
    if len(chapters) == 1:
        return f'<section class="travessia-capa">{scenes[0]}</section>'
    return ('<section class="travessia-capa"><fieldset><legend>Capítulos da escola</legend>'
            f'<div class="travessia-capitulos cenas-{len(chapters)}">'
            + ''.join(scenes) + '</div></fieldset></section>')
