"""Provisionamento local do Assistant Core, sem URL nem segredo configuráveis no navegador."""
import argparse
import getpass
import json
import secrets
import re

from sqlalchemy import select, update

from . import models as m
from .access_security import bind_access
from .assistant_core import aliases, credentials, installation_origin
from .assistant_core_models import AssistantCoreInstallation, AssistantCoreSchool
from .db import SessionLocal
from .integration_core import seal


def provision(db, mode, origin, secret, installation_id=None):
    clean = installation_origin(origin, mode)
    if not 32 <= len(secret.encode()) <= 512 or any(char.isspace() for char in secret):
        raise ValueError('Use um segredo exclusivo de 32 a 512 bytes sem espaços.')
    row = db.scalar(select(AssistantCoreInstallation).where(AssistantCoreInstallation.id == 1).with_for_update())
    if installation_id is not None and installation_id != '' and not re.fullmatch(r'[a-z][a-z0-9-]{1,47}', installation_id):
        raise ValueError('Identificador da instalação inválido.')
    from .integration_core import unseal
    previous_id = unseal(row.encrypted_credentials).get('installation_id', '') if row else ''
    if installation_id is None:
        installation_id = previous_id
    if row:
        _, alias_key = credentials(row)
        if (row.mode, row.origin, previous_id) != (mode, clean, installation_id):
            db.execute(update(AssistantCoreSchool).where(AssistantCoreSchool.enabled.is_(True))
                       .values(enabled=False, version=AssistantCoreSchool.version + 1))
        row.version += 1
    else:
        row = AssistantCoreInstallation(id=1)
        db.add(row)
        alias_key = secrets.token_hex(32)
    row.mode = mode
    row.origin = clean
    row.encrypted_credentials = seal({'secret': secret, 'alias_key': alias_key, 'installation_id':installation_id})


def main():
    parser = argparse.ArgumentParser(description='Configurar o Assistant Core no servidor PIGE360.')
    commands = parser.add_subparsers(dest='command', required=True)
    setup = commands.add_parser('provision')
    setup.add_argument('--mode', required=True, choices=('remote', 'private'))
    setup.add_argument('--origin', required=True)
    setup.add_argument('--installation-id', help='Identificador exclusivo da instalação no Core central.')
    alias = commands.add_parser('aliases')
    alias.add_argument('--school-id', required=True)
    alias.add_argument('--user-id', required=True)
    commands.add_parser('deprovision')
    args = parser.parse_args()
    if args.command == 'provision':
        secret = getpass.getpass('Segredo de assinatura do PIGE no Core: ')
        if secret != getpass.getpass('Confirme o segredo: '):
            parser.error('Os segredos não coincidem.')
        with SessionLocal.begin() as db:
            try:
                provision(db, args.mode, args.origin, secret, args.installation_id)
            except ValueError as error:
                parser.error(str(error))
        print('Serviço provisionado. Autorize as escolas no Gestor antes de usar.')
        return
    with SessionLocal.begin() as db:
        row = db.get(AssistantCoreInstallation, 1)
        if not row:
            parser.error('Serviço ainda não provisionado.')
        if args.command == 'aliases':
            school = db.get(m.School, args.school_id)
            user = db.get(m.User, args.user_id)
            if not school or not school.active or not user or not user.active:
                parser.error('Escola ou conta indisponível.')
            bind_access(db, user, school.id)
            _, key = credentials(row)
            tenant, subject = aliases(key, school.id, user.id)
            from .integration_core import unseal
            installation_id = unseal(row.encrypted_credentials).get('installation_id', '')
            if installation_id:
                tenant, subject = installation_id + ':' + tenant, installation_id + ':' + subject
            print(json.dumps({'tenant': tenant, 'subject': subject, 'role': user.role}))
            return
        if input('Para desativar todas as escolas e remover o vínculo local, digite DESATIVAR: ') != 'DESATIVAR':
            parser.error('Operação cancelada.')
        db.execute(update(AssistantCoreSchool).where(AssistantCoreSchool.enabled.is_(True))
                   .values(enabled=False, version=AssistantCoreSchool.version + 1))
        db.delete(row)
    print('Serviço desprovisionado. Nenhum dado escolar foi alterado.')


if __name__ == '__main__':
    main()
