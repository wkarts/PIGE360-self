"""Server-rendered institutional sites. The same renderer serves preview and publication.

All editorial text is plain text. URLs are checked again here, independently of
input validation, so legacy/database values cannot turn into active markup.
"""
import html
import math
import re
from datetime import datetime
from pathlib import Path
from urllib.parse import unquote, urlsplit
from zoneinfo import ZoneInfo


THEMES = {'horizon', 'editorial', 'culture', 'campus'}
COVER_MODULES = {
    'asas': 'website_asas', 'patio': 'website_alternatives', 'farol': 'website_alternatives',
    'travessia': 'website_travessia', 'almanaque': 'website_almanaque', 'mosaico': 'website_mosaico',
}
CURRENT_DIRECTIONS = set(COVER_MODULES)
DIRECTIONS = {'standard', 'atelier', 'rota', 'nucleo', 'praca', 'caderno', 'revista'} | CURRENT_DIRECTIONS
SECTION_KINDS = {'cards', 'split', 'gallery', 'steps', 'cta', 'news', 'agenda', 'text'}


def escape(value):
    return html.escape(str(value or ''), quote=True)


def safe_url(value, image=False):
    if not isinstance(value, str) or not value or len(value) > 1000:
        return ''
    decoded = unquote(value)
    if value != value.strip() or any(ord(c) < 32 or ord(c) == 127 for c in decoded) or '\\' in decoded:
        return ''
    try:
        url = urlsplit(value)
        port = url.port
        if url.username or url.password or (port is not None and not 1 <= port <= 65535):
            return ''
        if url.scheme == 'https' and url.hostname:
            return value
        if not url.scheme and not url.netloc:
            if value.startswith('/') and not decoded.startswith('//'):
                return value if not image or value.startswith('/api/v1/') else ''
            if not image and re.fullmatch(r'#[a-zA-Z][a-zA-Z0-9_-]*', value):
                return value
        if not image and url.scheme in {'mailto', 'tel'} and url.path and not url.netloc:
            return value
    except (ValueError, UnicodeError):
        pass
    return ''


def paragraphs(value, css=''):
    attribute = f' class="{css}"' if css else ''
    return ''.join(f'<p{attribute}>{escape(p)}</p>'
                   for p in str(value or '').split('\n\n') if p.strip())


# Drawn arrows keep the links legible on phones with incomplete symbol fonts.
LINK_ARROW = '<span class="link-arrow" aria-hidden="true"><svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M3 13L13 3M4 3h9v9"/></svg></span>'


def action(value, css='text-link', current=None):
    if not isinstance(value, dict):
        return ''
    url = safe_url(value.get('url'))
    label = value.get('label')
    if not url or not label:
        return ''
    active = ' aria-current="page"' if current == url else ''
    return f'<a class="{css}" href="{escape(url)}"{active}>{escape(label)}{LINK_ARROW if css != "nav-link" else ""}</a>'


# Uma chave que nunca pode vir do JSON da escola. A URL pode se repetir em vários lugares.
_PHOTO_SLOT = object()


def _preview_locations(node, path=''):
    if isinstance(node, list):
        return [_preview_locations(child, f'{path}.{i}') for i, child in enumerate(node)]
    if not isinstance(node, dict):
        return node
    result = {k: _preview_locations(v, f'{path}.{k}' if path else k) for k, v in node.items()}
    if 'url' in result and re.fullmatch(r'hero_image|hero_gallery[.]\d+|image|sections[.]\d+(?:[.]items[.]\d+)?[.]image', path):
        result[_PHOTO_SLOT] = path
    return result


def picture(value, css='', eager=False):
    if not isinstance(value, dict):
        return ''
    url = safe_url(value.get('url'), image=True)
    if not url:
        return ''
    def focal(key):
        try:
            result = float(value.get(key, 50))
            return max(0, min(100, result)) if math.isfinite(result) else 50
        except (ValueError, TypeError):
            return 50
    position = f'{focal("focal_x"):g}% {focal("focal_y"):g}%'
    slot = f' data-photo-slot="{value[_PHOTO_SLOT]}"' if _PHOTO_SLOT in value else ''
    return (f'<img class="photo {css}"{slot} src="{escape(url)}" alt="{escape(value.get("alt"))}" '
            f'style="object-position:{position}" loading="{"eager" if eager else "lazy"}" '
            f'decoding="async" referrerpolicy="no-referrer">')


def _post(post, event=False):
    title = escape(post.get('title'))
    summary = paragraphs(post.get('summary'))
    content = paragraphs(post.get('content'))
    # Current community posts have no mandatory image. Explicit editorial blocks
    # can illustrate stories without inventing an image or changing their audience.
    media = picture(post.get('image'))
    meta = ''
    if event:
        try:
            date = datetime.fromisoformat(str(post.get('event_start', '')).replace('Z', '+00:00'))
            if date.tzinfo is not None:
                date = date.astimezone(ZoneInfo('America/Bahia'))
            months = ('JAN', 'FEV', 'MAR', 'ABR', 'MAI', 'JUN', 'JUL', 'AGO', 'SET', 'OUT', 'NOV', 'DEZ')
            meta = f'<time datetime="{escape(post.get("event_start"))}"><b>{date.day:02}</b> {months[date.month-1]} <span>{date.year}</span></time>'
        except (TypeError, ValueError):
            meta = ''
        if post.get('location'):
            meta += f'<p class="location">{escape(post["location"])}</p>'
    details = f'<details class="story-details"><summary>Ler publicação</summary><div class="prose">{content}</div></details>' if content else ''
    return f'<article class="story {"event" if event else ""}">{media}{meta}<h3>{title}</h3>{summary}{details}</article>'


def magazine_services(design, admission_url, portal_url):
    """Use the actual menu targets, including after an editor renames a page."""
    pages = {'/' + page['slug']: page for page in design.get('pages', [])
             if isinstance(page, dict) and page.get('slug') and page.get('published', True)}
    links = {}
    if admission_url:
        links['enrollment'] = {'url': admission_url, 'label': 'Matrícula online'}
    if portal_url:
        links['portal'] = {'url': portal_url, 'label': 'Portal da família'}
    for link in design.get('menu', []):
        target = pages.get(link.get('url')) if isinstance(link, dict) else None
        if not target:
            continue
        if target.get('show_family_links'):
            links.setdefault('enrollment', link)
        elif target.get('show_contact_details'):
            links.setdefault('contact', link)
        elif any(section.get('kind') == 'agenda' and section.get('visible', True) for section in target.get('sections', [])):
            links.setdefault('calendar', link)
    icons = {
        'enrollment': 'M2 8l10-5 10 5-10 5z M6 10v6q6 5 12 0v-6 M22 8v7',
        'portal': 'M3 21v-2a6 6 0 016-6h6a6 6 0 016 6v2 M16 7a4 4 0 11-8 0 4 4 0 018 0',
        'calendar': 'M4 5h16v16H4z M8 3v4 M16 3v4 M4 10h16 M8 14h2 M14 14h2 M8 17h2',
        'contact': 'M3 4h18v13H9l-6 4z M7 9h10 M7 12h7',
    }
    services = []
    for key, path in icons.items():
        link = links.get(key)
        if link and safe_url(link.get('url')) and link.get('label'):
            icon = f'<svg aria-hidden="true" viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-linejoin="round" stroke-linecap="round" stroke-width="1.6"><path d="{path}"/></svg>'
            services.append(f'<a href="{escape(link["url"])}">{icon}{escape(link["label"])}{LINK_ARROW}</a>')
    if not services:
        return ''
    return '<nav class="revista-services container" aria-label="Serviços para famílias">' + ''.join(services) + '</nav>'


def sharing_tags(origin, path, name, title, site, design):
    """Generate a share card from the current page, never from the request URL."""
    if not origin or not re.fullmatch(r'/(?:[a-z][a-z0-9-]{0,59})?', path):
        return ''
    canonical = origin + path
    caption = ' '.join((site.get('introduction') or site.get('headline') or '').split())[:300]
    properties = {
        'og:type': 'website', 'og:locale': 'pt_BR', 'og:site_name': name,
        'og:title': title, 'og:description': caption, 'og:url': canonical,
    }
    choices = [design.get('hero_image'), *(design.get('hero_gallery') or [])]
    for image in choices:
        if not isinstance(image, dict):
            continue
        url = safe_url(image.get('url'), image=True)
        if url:
            properties['og:image'] = origin + url if url.startswith('/') else url
            properties['og:image:alt'] = image.get('alt') or title
            break
    card = 'summary_large_image' if 'og:image' in properties else 'summary'
    return (f'<link rel="canonical" href="{escape(canonical)}">'
            f'<meta name="twitter:card" content="{card}">' +
            ''.join(f'<meta property="{key}" content="{escape(value)}">'
                    for key, value in properties.items() if value))


def render(data, *, origin='', preview=False):
    school, site, brand = data['school'], dict(data['website']), data['identity']
    home_design = site.get('design') or {}
    design = dict(home_design)
    composition_v2 = design.get('composition_version') == 2
    page = data.get('page') if isinstance(data.get('page'), dict) else None
    if preview:
        if page is None:
            design = _preview_locations(design)
        else:
            page = _preview_locations(page)
    if page is not None:
        site.update(headline=page.get('title', ''), introduction=page.get('introduction', ''), about='', notice='')
        design.update(configured=True, sections=page.get('sections') or [],
                      hero_image=page.get('image'), hero_gallery=[], eyebrow='')
    # Pydantic may materialize defaults on publication; these are equivalent to
    # legacy {}. Only configured sections suppress the legacy content fallback.
    sections_configured = bool(design.get('configured') or design.get('sections'))
    custom_design = sections_configured or any(design.get(key) for key in ('eyebrow', 'hero_image', 'hero_gallery', 'primary_action', 'secondary_action', 'menu', 'footer_text', 'header_sticky', 'mobile_actions'))
    name = brand.get('display_name') or school['name']
    theme = site.get('theme') if site.get('theme') in THEMES else 'horizon'
    direction = design.get('direction') if design.get('direction') in DIRECTIONS else 'standard'
    def color(key, fallback):
        value = brand.get(key)
        return value if isinstance(value, str) and re.fullmatch(r'#[0-9a-fA-F]{6}', value) else fallback
    primary, secondary = color('primary_color', '#006D77'), color('secondary_color', '#193549')
    # An empty override follows the live institution theme, including its uploaded font.
    fonts = {'system': 'system-ui,sans-serif', 'arial': 'Arial,Helvetica,sans-serif',
             'verdana': 'Verdana,Geneva,sans-serif', 'georgia': 'Georgia,serif',
             'times': '"Times New Roman",Times,serif', 'serif': 'Georgia,serif', 'sans': 'Arial,sans-serif'}
    override = site.get('font_override', '')
    font = fonts.get(override, 'var(--institution-font,system-ui,sans-serif)')
    logo_url = brand.get('logo_url', '')
    logo = f'<img class="logo" src="{escape(logo_url)}" alt="">' if re.fullmatch(r'/api/v1/institution/assets/[0-9a-f]{64}\.png', logo_url) else ''
    primary_action = design.get('primary_action') or ({'url': site.get('admission_url'), 'label': 'Inscrição e matrícula'} if site.get('admission_url') else {'url': '#contato', 'label': 'Conheça a escola'})
    secondary_action = design.get('secondary_action') or {'url': site.get('portal_url'), 'label': 'Portal do Aluno' if custom_design else 'Portal da família'}
    # Header/footer/mobile actions are global configuration, unlike section CTAs.
    # On an internal page their anchors must target the home they were authored for.
    if page is not None:
        primary_action = dict(primary_action)
        secondary_action = dict(secondary_action)
        for global_action in (primary_action, secondary_action):
            if isinstance(global_action.get('url'), str) and global_action['url'].startswith('#'):
                global_action['url'] = '/' + global_action['url']
    actions = action(primary_action, 'button') + action(secondary_action, 'button secondary')
    admission_url = safe_url(site.get('admission_url'))
    configured_action_urls = {
        safe_url(candidate.get('url')) for candidate in (primary_action, secondary_action)
        if isinstance(candidate, dict)
    }
    admission_action = ({'url': admission_url, 'label': 'Matrículas'}
                        if admission_url and admission_url not in configured_action_urls else None)
    admission_cta = action(admission_action, 'button admission-button')
    hero_actions = actions + admission_cta
    header_actions = admission_cta + actions
    cover_actions = hero_actions
    if direction == 'revista':
        portal = {'url': site.get('portal_url'), 'label': 'Portal da família'}
        header_actions = action(portal, 'button') or action(secondary_action, 'button')
        cover_actions = action(primary_action, 'button')
    if direction in CURRENT_DIRECTIONS:
        from importlib import import_module
        visuals = import_module('.' + COVER_MODULES[direction], package=__package__)
        # The label for admissions follows the actual configured URL or the
        # matching page even if applying a preset resolved a slug collision.
        enrollment = next((p for p in home_design.get('pages', [])
                           if p.get('published', True) and p.get('show_family_links')
                           and p.get('model_origin') == direction + ':matriculas'), None)
        target = admission_url or ('/' + enrollment['slug'] if enrollment else '')
        portal = {'url': site.get('portal_url'), 'label': 'Portal da família'}
        header_actions = action(portal, 'button secondary')
        enrollment_link = {'url': target, 'label': 'Matrículas'}
        header_actions += action(enrollment_link, 'button admission-button')
        cover_actions = actions
        if direction == 'mosaico' and target not in configured_action_urls:
            cover_actions += action(enrollment_link, 'button mosaic-admission')
    hero_copy = f'<div class="hero-copy"><p class="eyebrow">{escape(design.get("eyebrow"))}</p><h1>{escape(site.get("headline"))}</h1>{paragraphs(site.get("introduction"), "lead")}<div class="actions">{cover_actions}</div></div>'
    hero_image = picture(design.get('hero_image'), 'hero-photo', eager=True)
    def captioned(image, css='', eager=False):
        media = picture(image, css, eager)
        if not media:
            return ''
        caption = image.get('caption', '') if isinstance(image, dict) else ''
        return f'<figure class="captioned-photo">{media}<figcaption>{escape(caption)}</figcaption></figure>' if composition_v2 else media
    # The overall hero caption can also be stored on its central photograph.
    # Render that exact text once, below the mosaic, including on small screens.
    gallery = [captioned({**item, 'caption': ''} if composition_v2 and isinstance(item, dict)
                         and item.get('caption') == design.get('hero_caption') else item, eager=True)
               for item in (design.get('hero_gallery') or [])[:3]]
    gallery = [item for item in gallery if item]
    posts = [post for post in data.get('posts', []) if isinstance(post, dict)]
    news_posts = [_post(post) for post in posts if post.get('kind') != 'event']
    news = ''.join(news_posts)
    if theme == 'campus' and news_posts:
        lead = f'<div class="magazine-lead">{news_posts[0]}</div>'
        sides = '<div class="magazine-secondary">' + ''.join(news_posts[1:3]) + '</div>' if len(news_posts) > 1 else ''
        rest = '<div class="magazine-more">' + ''.join(news_posts[3:]) + '</div>' if len(news_posts) > 3 else ''
        news = f'<div class="magazine-news">{lead}{sides}{rest}</div>'
    agenda = ''.join(_post(post, True) for post in posts if post.get('kind') == 'event')

    if page is not None:
        breadcrumb = '<a class="text-link" href="/">← Página inicial</a>'
        family_actions = ''
        if page.get('show_family_links'):
            links = action({'url':site.get('admission_url'),'label':'Acessar matrícula online'}, 'button')
            links += action({'url':site.get('portal_url'),'label':'Portal da família'}, 'button secondary')
            if links:
                family_actions = f'<div class="actions">{links}</div>'
        page_copy = f'<div class="page-copy">{breadcrumb}<h1>{escape(page.get("title"))}</h1>{paragraphs(page.get("introduction"), "lead")}{family_actions}</div>'
        # A page may use the same cover in its leading content block; do not
        # repeat that large photograph above the page's own editorial layout.
        page_image_url = (page.get('image') or {}).get('url')
        leading_section = next((section for section in (page.get('sections') or []) if section.get('visible', True)), {})
        repeated_cover = page_image_url and page_image_url == (leading_section.get('image') or {}).get('url')
        page_media = f'<div class="page-media">{hero_image}</div>' if hero_image and not (composition_v2 and repeated_cover) else ''
        hero = f'<section class="hero internal-cover container">{page_copy}{page_media}</section>'
    elif direction in CURRENT_DIRECTIONS:
        hero = visuals.render_cover(site, design, hero_image, cover_actions, escape, paragraphs, picture)
    elif direction == 'revista':
        media = f'<div class="revista-photo">{hero_image}</div>' if hero_image else ''
        extras = f'<div class="revista-gallery">{"".join(gallery)}</div>' if gallery else ''
        hero = f'<section class="revista-cover container">{hero_copy}{media}{extras}</section>'
    elif direction == 'praca':
        shortcuts = ''.join(action(item, 'directory-link') for item in design.get('menu', [])[:6])
        hero = f'<section class="service-directory container">{hero_copy}<nav aria-label="Acesso rápido">{shortcuts}</nav></section>'
    elif direction == 'caderno':
        media = captioned(design.get("hero_image"), "field-photo", eager=True) if hero_image else ''
        hero = f'<section class="field-cover container">{media}{hero_copy}</section>'
    elif direction == 'atelier':
        hero = f'<section class="hero atelier-cover container"><div class="atelier-copy">{hero_copy}</div><div class="atelier-media">{hero_image or ""}</div></section>'
    elif direction == 'rota':
        route_items = ''.join(f'<span class="route-node"><b>{index:02}</b>{escape(item.get("title"))}</span>'
                             for index, item in enumerate(next((section.get('items', []) for section in design.get('sections', [])
                                                               if section.get('visible', True) and section.get('kind') == 'steps'), [])[:3], 1))
        hero = f'<section class="hero route-cover container"><div class="route-copy">{hero_copy}</div><div class="route-path">{route_items}{hero_image or ""}</div></section>'
    elif direction == 'nucleo':
        hero = f'<section class="hero nucleus-cover container"><div class="nucleus-copy">{hero_copy}</div><div class="nucleus-media">{hero_image or ""}</div></section>'
    elif theme == 'editorial':
        mosaic = gallery or ([hero_image] if hero_image else [])
        hero = f'<section class="hero editorial-cover"><div class="container">{hero_copy}<div class="hero-mosaic">{"".join(mosaic)}</div></div></section>'
    elif theme == 'culture':
        project_cover = f'<div class="project-cover">{hero_image}</div>' if hero_image and not composition_v2 else ''
        hero = f'<section class="hero culture-cover container">{hero_copy}{project_cover}</section>'
    elif theme == 'campus':
        # Magazine composition: title above a leading image and companion stories.
        companions = ''.join(f'<figure>{picture(item, eager=True)}<figcaption>{escape(item.get("alt"))}</figcaption></figure>' for item in (design.get('hero_gallery') or [])[:2] if safe_url(item.get('url'), image=True))
        side_images = f'<aside class="quick-links">{companions}</aside>' if companions else ''
        magazine_cover = f'<div class="magazine-cover"><div>{hero_image}</div>{side_images}</div>' if (hero_image or side_images) and not composition_v2 else ''
        hero = f'<section class="hero campus-cover container">{hero_copy}{magazine_cover}</section>'
    else:
        hero = f'<section class="hero institutional-cover {"has-photo" if hero_image else "no-photo"}"><div class="hero-art">{hero_image}</div><div class="container">{hero_copy}</div></section>'

    sections = design.get('sections') or []
    # A genuinely empty design retains the existing about/news/agenda content.
    # An explicit empty sections array on a configured design means intentional removal.
    if not sections_configured:
        sections = ([{'id': 'escola', 'kind': 'text', 'title': 'Nossa escola', 'text': site.get('about', '')}] if site.get('about') else [])
        sections += [{'id': 'novidades', 'kind': 'news', 'title': 'Histórias da escola'}, {'id': 'agenda', 'kind': 'agenda', 'title': 'Próximos encontros'}]
    if composition_v2 and not page and design.get('hero_caption'):
        caption = f'<p class="hero-caption">{escape(design["hero_caption"])}</p>'
        hero = hero.rsplit('</section>', 1)[0] + '<div class="container hero-caption-wrap">' + caption + '</div></section>'
    visible_sections = []
    used_ids = {'conteudo', 'contato', 'topo'}
    if composition_v2 and page is not None and page.get('show_contact_details'):
        used_ids.add('contato-institucional')
    for index, section in enumerate(sections[:20]):
        if not isinstance(section, dict) or section.get('visible', True) is False:
            continue
        section_id = section.get('id', '')
        if not re.fullmatch(r'[a-z][a-z0-9-]{0,59}', str(section_id)) or section_id in used_ids:
            section_id = f'secao-{index+1}'
            while section_id in used_ids:
                section_id += '-bloco'
        used_ids.add(section_id)
        kind = section.get('kind') if section.get('kind') in SECTION_KINDS else 'text'
        deferred_action = composition_v2 and (kind in {'split', 'cta'} or (theme == 'culture' and kind == 'steps'))
        section_action = action(section.get('action'), 'button' if kind == 'cta' and composition_v2 else 'text-link')
        eyebrow = f'<p class="eyebrow">{escape(section["eyebrow"])}</p>' if section.get('eyebrow') else ''
        heading = f'<div class="section-heading"><div>{eyebrow}<h2>{escape(section.get("title"))}</h2></div>{"" if deferred_action else section_action}</div>'
        if composition_v2 and not section.get('title') and not eyebrow and not action(section.get('action')):
            heading = ''
        text = paragraphs(section.get('text'), 'section-intro')
        trailing_action = section_action if deferred_action else ''
        media = captioned(section.get('image'))
        layout = section.get('layout', 'default') if composition_v2 else 'default'
        if layout not in {'default','pillars','feature','quote','magazine','dates','spotlight'}:
            layout = 'default'
        items = []
        for number, item in enumerate((section.get('items') or [])[:12], 1):
            if not isinstance(item, dict):
                continue
            item_eyebrow = f'<p class="eyebrow">{escape(item.get("eyebrow"))}</p>' if composition_v2 and item.get('eyebrow') else ''
            item_body = f'{captioned(item.get("image"))}<div class="item-copy">{item_eyebrow}<h3>{escape(item.get("title"))}</h3>{paragraphs(item.get("text"))}{action(item.get("action"))}</div>'
            step = f'<span class="step-number">{number:02}</span>' if kind == 'steps' or (composition_v2 and kind == 'split' and layout == 'default') else ''
            items.append(f'<article class="content-item">{step}{item_body}</article>')
        content_items = ''.join(items)
        if direction == 'asas' and not page and section_id == 'ensino' and kind == 'cards':
            content = visuals.render_stages(section, heading, text, items, escape)
        elif layout == 'magazine' and kind not in {'news', 'agenda'}:
            lead = f'<div class="composition-lead">{items[0]}</div>' if items else ''
            sides = f'<div class="composition-secondary">{"".join(items[1:3])}</div>' if len(items)>1 else ''
            rest = f'<div class="composition-more">{"".join(items[3:])}</div>' if len(items)>3 else ''
            content = f'{heading}{text}<div class="composition-magazine">{lead}{sides}{rest}</div>'
        elif kind in {'news', 'agenda'}:
            contents = news if kind == 'news' else agenda
            if kind == 'news' and layout == 'magazine' and theme != 'campus' and news_posts:
                lead = f'<div class="magazine-lead">{news_posts[0]}</div>'
                sides = '<div class="magazine-secondary">' + ''.join(news_posts[1:3]) + '</div>' if len(news_posts)>1 else ''
                rest = '<div class="magazine-more">' + ''.join(news_posts[3:]) + '</div>' if len(news_posts)>3 else ''
                contents = f'<div class="magazine-news">{lead}{sides}{rest}</div>'
            empty = 'Novas histórias serão publicadas aqui.' if kind == 'news' else 'Consulte a escola para os próximos encontros.'
            contents = contents or f'<p class="empty">{empty}</p>'
            grid = 'news-grid' if kind == 'news' else 'agenda-grid'
            content = f'{heading}{text}<div class="{grid}">{contents}</div>'
        elif kind == 'split' and layout == 'feature':
            feature_heading = f'<div class="section-heading"><div>{eyebrow}<h2>{escape(section.get("title"))}</h2></div></div>'
            content = f'<div class="split-media">{media}</div><div class="split-copy">{feature_heading}{text}<div class="items-grid">{"".join(items)}</div>{action(section.get("action"), "button")}</div>'
        elif kind == 'split' and layout == 'quote':
            quote = f'<blockquote class="family-quote">{"".join(items)}</blockquote>' if items else ''
            content = f'<div class="split-media">{media}{quote}</div><div class="split-copy">{heading}{text}{trailing_action}</div>'
        elif kind == 'split':
            # Split routines need one grid wrapper; card-like sections add their own below.
            if composition_v2 and items:
                content_items = f'<div class="items-grid">{content_items}</div>'
            content = f'<div class="split-media">{media}</div><div class="split-copy">{heading}{text}{content_items}{trailing_action}</div>' if media else f'<div class="split-copy">{heading}{text}{content_items}{trailing_action}</div>'
        elif kind == 'cta':
            content = f'{media}<div>{heading}{text}{trailing_action}</div>'
        elif composition_v2 and theme == 'culture' and kind == 'steps':
            content = f'<div class="process-copy">{heading}{text}{trailing_action}</div><div class="items-grid">{content_items}</div>'
        elif kind == 'text':
            content = f'{heading}<div class="prose">{text}</div>{media}'
        else:
            content = f'{heading}{text}{media}<div class="items-grid">{content_items}</div>'
        visible_sections.append((section_id, section.get('title', ''), f'<section id="{section_id}" class="content-section section-{kind} layout-{layout}"><div class="container section-inner">{content}</div></section>'))
    menu = [dict(item) for item in (home_design.get('menu') or [])[:8] if isinstance(item, dict)]
    if not menu:
        if page is None:
            menu = [{'url': '#' + sid, 'label': title} for sid, title, _ in visible_sections[:6] if title]
        else:
            home_sections = home_design.get('sections') or []
            if not home_design.get('configured') and not home_sections:
                home_sections = ([{'id': 'escola', 'title': 'Nossa escola'}] if data['website'].get('about') else [])
                home_sections += [{'id': 'novidades', 'title': 'Histórias da escola'}, {'id': 'agenda', 'title': 'Próximos encontros'}]
            menu = [{'url': '#' + item['id'], 'label': item.get('title', '')}
                    for item in home_sections[:6] if isinstance(item, dict) and item.get('visible', True)
                    and re.fullmatch(r'[a-z][a-z0-9-]{0,59}', str(item.get('id', ''))) and item.get('title')]
        menu += [{'url': '/' + item['slug'], 'label': item.get('title', '')}
                 for item in (home_design.get('pages') or [])[:12] if isinstance(item, dict)
                 and item.get('published') and re.fullmatch(r'[a-z][a-z0-9-]{0,59}', str(item.get('slug', '')))]
        menu += [{'url': '#contato', 'label': 'Contato'}]
    # Home is the public root, never an anchor on the currently selected page.
    # Older editors could save a link labelled "Início" to a separate page.
    home_labels = {'home', 'início', 'inicio', 'página inicial', 'pagina inicial'}
    def home_entry(item):
        return item.get('url') == '/' or str(item.get('label', '')).strip().casefold() in home_labels

    home_label = next((item['label'] for item in menu if item.get('label') and home_entry(item)), 'Início')
    menu = [{'label': home_label, 'url': '/'}] + [item for item in menu if not home_entry(item)]
    # Only global navigation anchors point home. Section actions stay local.
    if page is not None:
        for item in menu:
            if isinstance(item.get('url'), str) and item['url'].startswith('#'):
                item['url'] = '/' + item['url']
    current = '/' if page is None else '/' + page.get('slug', '')
    navigation = ''.join(action(item, 'nav-link', current=current) for item in menu)
    desktop_nav = f'<nav class="desktop-nav" aria-label="Navegação principal">{navigation}</nav>'
    mobile_extra = secondary_action
    if direction in CURRENT_DIRECTIONS:
        mobile_extra = portal
        if target and not any(item.get('url') == target for item in menu):
            navigation += action(enrollment_link, 'nav-link', current=current)
    if direction == 'revista' and safe_url(site.get('portal_url')):
        mobile_extra = {'url': site['portal_url'], 'label': 'Portal da família'}
    if any(item.get('url') == mobile_extra.get('url') for item in menu):
        mobile_extra = None
    mobile_nav = f'<details class="mobile-menu"><summary aria-label="Abrir ou fechar menu"><span aria-hidden="true">☰</span> Menu</summary><nav aria-label="Navegação móvel">{navigation}{action(mobile_extra, "nav-link")}</nav></details>'
    header = f'<header id="topo" class="site-header {"is-sticky" if design.get("header_sticky") else ""}"><div class="container header-inner"><a class="wordmark" href="/" aria-label="{escape(name)} · Página inicial">{logo}<span>{escape(name)}</span></a>{desktop_nav}<div class="header-action">{header_actions}</div>{mobile_nav}</div></header>'
    topline = f'<div class="site-topline"><div class="container"><span>{escape(design.get("topline"))}</span>{action(secondary_action, "topline-link")}</div></div>' if composition_v2 and design.get('topline') else ''
    notice = f'<aside class="notice container" role="status">{escape(site["notice"])}</aside>' if site.get('notice') else ''
    if direction == 'revista' and page is None:
        if notice:
            notice = f'<aside class="revista-campaign"><div class="container"><p>{escape(site["notice"])}</p>{action(secondary_action, "text-link")}</div></aside>'
        notice += magazine_services(design, admission_url, safe_url(site.get('portal_url')))
    contact = ''.join(f'<p>{escape(school.get(key))}</p>' for key in ('address', 'phone', 'email') if school.get(key))
    contact_section = f'<section id="contato" class="contact"><div class="container contact-inner"><div><p class="eyebrow">VAMOS CONVERSAR</p><h2>Conheça a escola de perto.</h2><address>{contact or "Entre em contato com a Secretaria."}</address></div><div class="actions">{actions}</div></div></section>'
    show_page_contact = composition_v2 and page is not None and page.get('show_contact_details')
    page_contact = ''
    if show_page_contact:
        contact_items = []
        for key, label, scheme in [('address', 'Endereço', ''), ('phone', 'Telefone', 'tel:'), ('email', 'E-mail', 'mailto:')]:
            value = str(school.get(key) or '').strip()
            if not value:
                continue
            url = safe_url(scheme + value) if scheme else ''
            display = f'<a href="{escape(url)}">{escape(value)}</a>' if url else escape(value)
            contact_items.append(f'<div><h3>{label}</h3><p>{display}</p></div>')
        channels = '<address class="contact-channels">' + ''.join(contact_items) + '</address>' if contact_items else '<p class="empty">Os canais de atendimento serão disponibilizados em breve.</p>'
        page_contact = f'<section id="contato-institucional" class="content-section page-contact"><div class="container"><h2>Canais de atendimento</h2>{channels}</div></section>'
    top_target = '/' if page is not None else ('#topo' if composition_v2 else '#conteudo')
    if direction in CURRENT_DIRECTIONS:
        from .website_footer import render_footer
        extra = '' if any(item.get('url') == secondary_action.get('url') for item in menu) else action(secondary_action, 'nav-link')
        footer = render_footer(school, design, name, logo, navigation, extra, top_target)
    else:
        # Preserve the layout of sites saved before the new catalog.
        footer_id = ' id="contato"' if composition_v2 else ''
        footer_class = 'site-footer footer-compact' if composition_v2 else 'site-footer'
        footer_contact = f'<address>{contact}</address>' if composition_v2 and contact and not show_page_contact else ''
        location = safe_url(school.get('map_url'))
        if school.get('address') and location.startswith('https://www.google.com/maps/search/?'):
            footer_contact += f'<a class="footer-link" href="{escape(location)}" target="_blank" rel="noopener noreferrer">Ver no mapa{LINK_ARROW}</a>'
        cnpj = school.get('cnpj') if design.get('show_cnpj') is True else ''
        document = f'<p>CNPJ {escape(cnpj)}</p>' if cnpj else ''
        footer = f'<footer{footer_id} class="{footer_class}"><div class="container footer-inner"><div><strong>{escape(name)}</strong>{paragraphs(design.get("footer_text"))}{document}</div><nav aria-label="Navegação do rodapé">{navigation}</nav><div>{footer_contact}{action(secondary_action, "footer-link")}<a class="footer-link" href="{top_target}">Voltar ao início ↑</a></div></div></footer>'
    if composition_v2 or direction in CURRENT_DIRECTIONS:
        # Complete compositions already contain an editable visit/contact module.
        # Keep authoritative contact details in the footer instead of duplicating a CTA section.
        contact_section = ''
    heading_style = design.get('heading_style') if composition_v2 else 'inherit'
    heading_class = ' editorial-titles' if heading_style == 'editorial' else ''
    mobile_actions = f'<nav class="mobile-actions" aria-label="Ações rápidas">{hero_actions}</nav>' if design.get('mobile_actions') else ''
    title = f'{page.get("title", "")} · {name}' if page is not None else name
    css = Path(__file__).with_name('website.css').read_text()
    if direction in CURRENT_DIRECTIONS:
        css += '\n' + Path(__file__).with_name('website_footer.css').read_text()
        stylesheet = COVER_MODULES[direction] + '.css'
        css += '\n' + Path(__file__).with_name(stylesheet).read_text()
        css += '\n:root{--accent:var(--brand);--sun:#ffda40}'
    direction_class = f' direction-{direction}' if direction != 'standard' else ''
    content_blocks = ''.join(item[2] for item in visible_sections)
    if direction == 'revista' and page is None:
        kinds = [section.get('kind') for section in sections if isinstance(section, dict) and section.get('visible', True)]
        if len(kinds) == 2 and set(kinds) == {'news', 'agenda'}:
            content_blocks = f'<div class="revista-bulletin container">{content_blocks}</div>'
    sharing = sharing_tags(origin, current, name, title, site, design)
    return f'''<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>{escape(title)}</title>{sharing}<meta name="description" content="{escape(site.get('introduction'))}"><meta name="theme-color" content="{primary}"><link rel="manifest" href="/manifest.webmanifest"><link rel="apple-touch-icon" href="/api/v1/institution/icon.png?size=180"><link rel="stylesheet" href="/api/v1/institution/theme.css"><link rel="icon" href="/api/v1/institution/icon.png?size=32"><style>{css}:root{{--brand:{primary};--ink:{secondary};--font:{font};--heading-font:var(--font)}}</style></head><body class="{theme}{direction_class}{heading_class}{' composition-v2' if composition_v2 else ''}{' is-internal' if composition_v2 and page is not None else ''}{' with-mobile-actions' if mobile_actions else ''}"><a class="skip" href="#conteudo">Ir para o conteúdo</a>{topline}{header}<main id="conteudo">{hero}{notice}{page_contact}{content_blocks}{contact_section}</main>{footer}{mobile_actions}</body></html>'''
