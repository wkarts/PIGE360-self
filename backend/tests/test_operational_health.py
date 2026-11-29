"""Sondas locais, evidências do host e isolamento do diagnóstico administrativo."""
from datetime import datetime, timedelta, timezone
import json
import os
from pathlib import Path
import subprocess
import sys
import time

import pytest
from app import diagnostics, ocr_health, stack_monitor, telemetry


def test_ocr_probe_checks_owner_age_and_deadline(tmp_path, monkeypatch):
    state = tmp_path / 'health'
    assert ocr_health.probe(state)[1].startswith('heartbeat_missing')
    stamp = time.time()
    monkeypatch.setattr(ocr_health.time, 'time', lambda: stamp)
    for age, code in [(179, 'ok'), (180, 'heartbeat_stale'), (-1, 'clock_mismatch')]:
        state.write_text(json.dumps({'pid':os.getpid(), 'time':stamp-age, 'max_age':180}))
        assert ocr_health.probe(state)[1].split(':')[0] == code
    state.write_text(json.dumps({'pid':os.getpid(), 'time':stamp-220}))
    monkeypatch.setenv('OCR_TIMEOUT_SECONDS','180')
    assert ocr_health.probe(state)[0]
    def missing(*_):
        raise ProcessLookupError
    monkeypatch.setattr(os,'kill',missing)
    assert ocr_health.probe(state)[1].startswith('process_missing')
    state.write_text('[]')
    assert ocr_health.probe(state)[1].startswith('heartbeat_invalid')


def test_existing_docker_probe_runs_without_site_packages():
    backend = Path(__file__).resolve().parents[1]
    check = subprocess.run([sys.executable, '-S', '-m', 'app.ocr_worker', '--health'],
                           cwd=backend, capture_output=True, text=True, timeout=5)
    assert check.returncode in (0,1)
    assert not check.stderr
    if check.returncode:
        assert check.stdout.startswith(('heartbeat_', 'process_missing', 'clock_mismatch', 'probe_io_error'))


@pytest.mark.parametrize('array', [True, False])
def test_compose_inventory_uses_active_services_and_worst_replica(monkeypatch, array):
    rows = [{'Service':'worker-ocr','State':'running','Health':v,'Secrets':'excluir'} for v in ('healthy','unhealthy')]
    rows.append({'Service':'sogo-cache','State':'running','Health':''})
    def cli(args, **kwargs):
        raw = (json.dumps(rows) if array else '\n'.join(map(json.dumps, rows)))
        return subprocess.CompletedProcess(args,0,stdout='app\nworker-ocr\nsogo-cache\n' if 'config' in args else raw)
    monkeypatch.setattr(subprocess, 'run', cli)
    assert stack_monitor.collect(['docker','compose'])['services'] == {
        'worker-ocr':'unhealthy', 'sogo-cache':'running', 'app':'missing'}


def test_panel_distinguishes_failed_process_stale_sample_and_recovery(tmp_path, monkeypatch, client, admin):
    monkeypatch.setattr(telemetry,'directory',lambda:tmp_path)
    instant = datetime.now(timezone.utc)
    assert stack_monitor.report(tmp_path)['status'] == 'not_observed'
    stack_monitor.store({'observed_at':(instant-timedelta(minutes=4)).isoformat(),
                         'services':{'worker-ocr':'unhealthy'}}, tmp_path)
    telemetry.heartbeat('worker-ocr', force=True, reason='ocr_portuguese_missing')
    report = client.get('/api/v1/diagnostics/health',headers=admin).json()
    service = next(s for s in report['services'] if s['service']=='worker-ocr')
    assert service['status'] == 'failed' and service['reason']=='ocr_portuguese_missing'
    assert report['stack']['status']=='stale' and report['health_status']=='critical'
    telemetry.heartbeat('worker-ocr', force=True)
    stack_monitor.store({'observed_at':instant.isoformat(), 'services':{'worker-ocr':'healthy'}}, tmp_path)
    report = client.get('/api/v1/diagnostics/health',headers=admin).json()
    assert next(s for s in report['services'] if s['service']=='worker-ocr')['status']=='recent'
    assert report['stack']['status']=='recent'
    assert client.get('/api/v1/diagnostics/health').status_code==401
    with pytest.raises(ValueError):
        stack_monitor.store({'observed_at':instant.isoformat(),'services':{'worker-ocr':'arbitrary output'}},tmp_path)
    (tmp_path/'stack-health.json').write_text('corrompido')
    assert stack_monitor.report(tmp_path)['status']=='unreadable'


def test_ocr_shared_signal_uses_same_deadline(tmp_path, monkeypatch):
    monkeypatch.setattr(telemetry,'directory',lambda:tmp_path)
    instant=datetime.now(timezone.utc)
    (tmp_path/'worker-ocr.state.json').write_text(json.dumps({'timestamp':(instant-timedelta(seconds=180)).isoformat()}))
    assert diagnostics.service_observation('worker-ocr',180,instant)['reason']=='heartbeat_stale'


def test_host_probe_reports_timeout_or_known_reason_without_logging_raw_output(monkeypatch):
    cid='a'*64
    last={'ExitCode':1,'Output':'heartbeat_stale: algum detalhe privado'}
    def docker(args, **kwargs):
        assert args[:2] == ['docker','inspect']
        return subprocess.CompletedProcess(args, 0, stdout=cid+' 2 true '+json.dumps([last])+'\n')
    monkeypatch.setattr(subprocess,'run',docker)
    details=stack_monitor.inspection({cid[:12]:'worker-ocr'})
    assert details == {'worker-ocr':{'restarts':2,'oom_killed':True,'exit_code':1,'reason':'heartbeat_stale'}}
    assert stack_monitor.probe_code('worker-ocr',-1,'Health check exceeded timeout (5s)') == 'timeout'
    assert stack_monitor.probe_code('app',1,'private traceback') == 'probe_failed'
    sample=stack_monitor.sanitize({'observed_at':datetime.now(timezone.utc).isoformat(),
                                   'services':{'worker-ocr':'unhealthy'},'details':details})
    assert sample['details']==details
    details['worker-ocr']['reason']='conteúdo livre'
    with pytest.raises(ValueError):
        stack_monitor.sanitize({'observed_at':sample['observed_at'],'services':sample['services'],'details':details})
