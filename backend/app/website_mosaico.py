"""Mosaico. All destinations and photos come from the shared site renderer."""


def render_cover(site, design, hero_image, cover_actions, escape, paragraphs, picture):
    def tile(media, photo, css):
        if not media:
            return ''
        caption = photo.get('caption')
        label = ''
        if caption and caption != design.get('hero_caption'):
            label = f'<figcaption>{escape(caption)}</figcaption>'
        return f'<figure class="{css}"><div>{media}</div>{label}</figure>'

    headline = escape(site.get('headline'))
    eyebrow = escape(design.get('eyebrow'))
    intro = paragraphs(site.get('introduction'), 'lead')
    feature = tile(hero_image, design.get('hero_image'), 'mosaic-feature')
    gallery = ''.join(tile(picture(photo, 'gallery-photo', eager=True), photo, 'mosaic-snapshot')
                      for photo in (design.get('hero_gallery') or [])[:3])
    return (
        '<section class="mosaic-cover container">'
        '<div class="mosaic-showcase"><div class="hero-copy">'
        '<div class="mosaic-pattern" aria-hidden="true"><i></i><i></i><i></i><i></i></div>'
        f'<p class="eyebrow">{eyebrow}</p><h1>{headline}</h1>{intro}</div>{feature}</div>'
        f'<div class="mosaic-strip">{cover_actions}{gallery}</div>'
        '</section>'
    )
