"""Configuração pública do site institucional. Nenhum script ou segredo é aceito."""
from urllib.parse import unquote, urlsplit

from pydantic import Field, ValidationError, field_validator, model_validator

from .config import settings
from .schemas import Input
from .website_origins import normalized_authority, public_origin


TRACKERS = ('google_analytics_id', 'google_ads_id', 'google_tag_manager_id', 'meta_pixel_id')
TOKEN = r'^[A-Za-z0-9_-]{0,128}$'


class WebsiteMarketing(Input):
    google_analytics_id: str = Field(default='', pattern=r'^(G-[A-Z0-9]{4,20})?$')
    google_ads_id: str = Field(default='', pattern=r'^(AW-[0-9]{5,20})?$')
    google_tag_manager_id: str = Field(default='', pattern=r'^(GTM-[A-Z0-9]{4,20})?$')
    meta_pixel_id: str = Field(default='', pattern=r'^([0-9]{5,20})?$')
    google_site_verification: str = Field(default='', pattern=TOKEN)
    meta_domain_verification: str = Field(default='', pattern=TOKEN)
    google_ads_conversion_label: str = Field(default='', pattern=TOKEN)
    privacy_url: str = Field(default='', max_length=500)

    @field_validator('privacy_url')
    @classmethod
    def privacy_policy(cls, value: str) -> str:
        if not value:
            return ''
        # Mesmo formato de domínio usado pela publicação. O caminho pode apontar
        # para uma página interna ou para uma política hospedada em outro site.
        decoded = value
        for _ in range(3):
            decoded = unquote(decoded)
        target = urlsplit(value)
        if (target.scheme != 'https' or '@' in target.netloc or not normalized_authority(target.netloc)
                or not decoded.isprintable() or any(c.isspace() for c in value)
                or any(c in decoded for c in '<>"\\')):
            raise ValueError('Informe o endereço HTTPS da política de privacidade, sem credenciais ou espaços.')
        return value

    @model_validator(mode='after')
    def conversion_requires_ads(self):
        if self.google_ads_conversion_label and not self.google_ads_id:
            raise ValueError('Informe o ID do Google Ads para usar o rótulo de conversão.')
        return self


def public_marketing(value: object) -> dict[str, str]:
    """Revalidar o JSON persistido e omitir qualquer configuração inválida."""
    if not value:
        return {}
    try:
        return WebsiteMarketing.model_validate(value).model_dump(exclude_defaults=True)
    except ValidationError:
        return {}


def allows_marketing(public_url: str) -> bool:
    """O site deve usar um domínio separado do Gestor e dos portais autenticados."""
    site = public_origin(public_url)
    if not site:
        return False
    config = settings()
    for origin in (config.app_url, config.portal_public_url, config.teacher_portal_public_url):
        if not origin:
            continue
        try:
            protected = normalized_authority(urlsplit(origin).netloc)
        except ValueError:
            return False
        # Cookies de sessão podem ser compartilhados entre portas do mesmo domínio.
        if not protected or protected[0] == site[0]:
            return False
    return True
