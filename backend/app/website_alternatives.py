"""Covers for the Pátio collage and the Farol project journal.

The shared renderer owns navigation, institutional identity, URL checking,
section order and publication. These layouts only compose its escaped media.
"""


def _photos(design, hero_image, picture, escape):
    """The shared renderer already places the overall caption below the cover."""
    def caption(entry):
        value = entry.get('caption')
        if not value or value == design.get('hero_caption'):
            return ''
        return f'<figcaption>{escape(value)}</figcaption>'

    if hero_image:
        yield hero_image, caption(design['hero_image'])
    for entry in (design.get('hero_gallery') or [])[:3]:
        media = picture(entry, 'gallery-photo', eager=True)
        if media:
            yield media, caption(entry)


def _collage(photos, copy):
    """Two wings around the text on desktop, one contact sheet on phones."""
    figures = [f'<figure><div>{media}</div>{caption}</figure>' for media, caption in photos]
    left = ''.join(figures[::2])
    right = ''.join(figures[1::2])
    sun = '''<svg class="patio-sun" aria-hidden="true" viewBox="0 0 128 128">
        <path fill="currentColor" d="M54 16 66 1l10 20L99 9l-3 23 28 4-19 19 21 13-23 10 13 25-26-4-2 26-22-17-15 18-9-24-25 11 6-26L0 82l18-19L1 45l25-6-4-24 22 8L47 4Z"/>
        <path d="M49 49l-1 10m28-10-1 10M42 72c6 23 34 23 43-1" fill="none" stroke="currentColor" stroke-linecap="round" stroke-width="5"/>
        </svg>'''
    doodle = '''<svg class="patio-doodle" aria-hidden="true" viewBox="0 0 130 93">
        <path fill="none" stroke="currentColor" stroke-width="10" stroke-linecap="round"
              d="M8 58Q45-29 32 56T64 44t18 17q-14 54 39-27"/>
        </svg>'''
    return (f'<section class="patio-cover"><div class="patio-spread photos-{len(figures)}">'
            f'<div class="patio-left">{left}{sun}</div>{copy}'
            f'<div class="patio-right">{right}{doodle}</div></div></section>')


def _journal(photos, copy):
    """Labelled radio controls make all photos available without scripts."""
    frames = [f'<figure>{media}{caption}</figure>' for media, caption in photos]
    if not frames:
        return f'<section class="farol-cover">{copy}</section>'
    if len(frames) == 1:
        gallery = f'<div class="farol-photos">{frames[0]}</div>'
    else:
        slides = []
        for number, frame in enumerate(frames, 1):
            checked = ' checked' if number == 1 else ''
            slides.append(
                f'<input type="radio" name="farol-slide" aria-label="Foto {number} de {len(frames)}"{checked}>'
                f'{frame}')
        gallery = ('<fieldset class="farol-photos"><legend>Fotos da escola</legend>'
                   + ''.join(slides) + '</fieldset>')
    return f'<section class="farol-cover">{gallery}{copy}</section>'


def render_cover(site, design, hero_image, cover_actions, escape, paragraphs, picture):
    headline = escape(site.get('headline'))
    eyebrow = escape(design.get('eyebrow'))
    introduction = paragraphs(site.get('introduction'), 'lead')
    copy = (f'<div class="hero-copy"><p class="eyebrow">{eyebrow}</p><h1>{headline}</h1>'
            f'{introduction}<div class="actions">{cover_actions}</div></div>')
    photos = _photos(design, hero_image, picture, escape)
    if design.get('direction') == 'patio':
        return _collage(photos, copy)
    return _journal(photos, copy)
