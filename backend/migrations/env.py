from alembic import context
from sqlalchemy import create_engine, pool
from app.config import settings
from app.notification_email import NotificationEmailSettings  # noqa: F401
from app.import_operations import ImportOperation  # noqa: F401
from app.user_invitations import UserInvitation  # noqa: F401
from app.school_website import SchoolWebsite  # noqa: F401
from app.website_visits import WebsiteVisit  # noqa: F401
from app.backups import BackupRun, BackupTarget  # noqa: F401
from app.crm_bridge_models import CRMBridgeRequest, CRMBridgeObservation  # noqa: F401
from app.enrollment_batches import EnrollmentBatch  # noqa: F401
from app.educacenso import Draft, Evidence  # noqa: F401
from app import operations_models  # noqa: F401
from app import workshop_models
from app.models import Base
from app.assistant_core_models import AssistantCoreInstallation, AssistantCoreSchool  # noqa: F401
from app.asaas_auto_pix_models import PixAuthorization, PixCycle  # noqa: F401
from app.asaas_card_models import CardCheckout, CardMandate  # noqa: F401
from app.institution import InstitutionAsset, InstitutionIdentity  # noqa: F401 — metadados dos ativos públicos
from app.contract_signatures import SchoolSigningCertificate, IssuedDocumentSignature  # noqa: F401
from app.school_community import SchoolCommunityPost  # noqa: F401
from app.personal_signing import GovBRSignatureSession  # noqa: F401

from app.mailcow import MailcowConfig, SchoolMailbox  # noqa: F401

from app.email_client import EmailConnection, EmailServerSettings, EmailSubmission  # noqa: F401
from app.fiscal_signing import SignedFiscalDocument  # noqa: F401
from app.certificate_alerts import CertificateAlertPreference  # noqa: F401
from app.lifecycle_models import RecordArchive  # noqa: F401

config = context.config
url = settings().database_url
if context.is_offline_mode():
    context.configure(url=url, target_metadata=Base.metadata, literal_binds=True, dialect_opts={'paramstyle':'named'})
    with context.begin_transaction(): context.run_migrations()
else:
    connectable = create_engine(url, poolclass=pool.NullPool)
    with connectable.connect() as connection:
        context.configure(connection=connection, target_metadata=Base.metadata, compare_type=True)
        with context.begin_transaction(): context.run_migrations()
    connectable.dispose()
