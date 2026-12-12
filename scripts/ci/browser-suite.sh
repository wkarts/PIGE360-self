#!/usr/bin/env bash
set -Eeuo pipefail
case "${1:?Informe a suíte}" in
  gestor)
    python scripts/e2e.py
    python scripts/e2e-assistant-embedded.py
    python scripts/e2e-management.py
    python scripts/e2e-settings-panels.py --evidencias ci-evidence/settings
    python scripts/e2e-diary-review.py --evidencias ci-evidence/diary-review
    python scripts/e2e-community.py
    python scripts/e2e-cadastres.py
    PIGE_ASSISTANT_EVIDENCE=ci-evidence/assistant-core python scripts/e2e-assistant-core.py
    PIGE_PHOTO_EVIDENCE=ci-evidence/student-photo python scripts/e2e-dossier-photo.py
    python scripts/e2e-workspace.py
    python scripts/e2e-mobile.py
    python scripts/e2e-email-client.py
    PIGE_INTEGRATION_SETTINGS_EVIDENCE=ci-evidence/integration-settings python scripts/e2e-integration-settings.py
    ;;
  secretaria)
    python scripts/e2e-record-lifecycle.py
    python scripts/e2e-manual-billing.py
    python scripts/e2e-finance-materials.py
    python scripts/e2e-enrollment-workspace.py
    python scripts/e2e-usability.py --evidencias ci-evidence/usability
    python scripts/e2e-movement-year.py --evidencias ci-evidence/movement-year
    python scripts/e2e-navigation-protocols.py --evidencias ci-evidence/navigation
    PIGE_EVIDENCE_DIR=ci-evidence/contract-reopening python scripts/e2e-contract-reopening.py
    python scripts/e2e-workshops.py
    python scripts/e2e-fiscal-signing.py
    python scripts/e2e-whitelabel.py
    ;;
  portais)
    python scripts/qa/capture-site-models.py
    python scripts/e2e-website-marketing.py --evidencias ci-evidence/website-marketing
    python scripts/e2e-site-photos.py --evidencias ci-evidence/site-photos
    python scripts/e2e-site-consent.py --evidencias ci-evidence/site-consent
    python scripts/e2e-access.py
    python scripts/e2e-user-profiles.py
    python scripts/e2e-whatsapp-scope.py
    python scripts/e2e-camera.py
    PIGE_E2E_EVIDENCE_DIR=ci-evidence/site-portal python scripts/e2e-online.py
    PIGE_E2E_EVIDENCE_DIR=ci-evidence/online-verification python scripts/e2e-online-verification.py
    ;;
  operacao)
    # Esta suíte já instala LibreOffice e Poppler para as prévias de documentos.
    python scripts/e2e-document-editor.py --evidencias ci-evidence/document-editor
    python scripts/e2e-contract-tools.py --evidencias ci-evidence/contract-tools
    python scripts/e2e-support.py
    python scripts/e2e-school-operations.py
    python scripts/e2e-academic-pilots.py
    python scripts/e2e-assisted.py
    python scripts/e2e-completion.py
    python scripts/e2e-continuity.py
    python scripts/e2e-diagnostics.py
    ;;
  *) echo "Suíte desconhecida" >&2; exit 2 ;;
esac
