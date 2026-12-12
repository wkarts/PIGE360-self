"""Validação compartilhada dos domínios de publicação e das integrações do site."""
import ipaddress
import re
from urllib.parse import urlsplit


def normalized_authority(value:str,default_port:int=443):
    """Normalize a Host header or HTTPS origin without accepting URL paths."""
    if not isinstance(value,str) or not value or len(value)>255 or value!=value.strip() or value.endswith(':'):return None
    try:
        parsed=urlsplit('//'+value)
        if parsed.path or parsed.query or parsed.fragment or parsed.username or parsed.password:return None
        host=parsed.hostname
        if not host:return None
        host=host.rstrip('.').encode('idna').decode('ascii').lower()
        port=parsed.port
        if port is None:port=default_port
        if not 1<=port<=65535:return None
        try:host=ipaddress.ip_address(host).compressed
        except ValueError:
            labels=host.split('.')
            if not labels or any(not re.fullmatch(r'[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?',label) for label in labels):return None
        return host,port
    except (UnicodeError,ValueError):return None


def public_origin(value:str):
    try:
        url=urlsplit(value)
        if (url.scheme.lower()!='https' or not url.netloc or url.path not in ('','/')
            or url.query or url.fragment or url.username or url.password):return None
        return normalized_authority(url.netloc)
    except ValueError:return None
