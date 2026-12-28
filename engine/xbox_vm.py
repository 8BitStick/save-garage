"""Mac-only Xbox VM pull and send-back. Runs the local helper scripts; never reads Microsoft tokens."""
import io
import json
import os
import subprocess
import threading
import time
import zipfile
from pathlib import Path

SCRIPTS = Path.home() / 'dev' / 'save-garage-vm-scripts'
PULL = SCRIPTS / 'pull-xbox-saves.sh'
SEND = SCRIPTS / 'send-xbox-saves.sh'
PULL_DIR = Path(os.environ.get('SG_VM_PULL_DIR') or (Path.home() / 'SaveGarageXboxSaves'))
CONFIRM = 'SEND TO XBOX'
TIMEOUT = 20 * 60

_LOCK = threading.Lock()
_JOB = {
    'status': 'idle',
    'action': None,
    'stage': None,
    'error': None,
    'log': '',
    'result': None,
    'started': None,
}


def public():
    with _LOCK:
        return dict(_JOB)


def _set(**kw):
    with _LOCK:
        _JOB.update(kw)


def _scripts_ready():
    if os.uname().sysname != 'Darwin':
        raise RuntimeError('Xbox VM pull and send-back run on the Mac.')
    if not PULL.is_file() or not SEND.is_file():
        raise RuntimeError('The Xbox VM scripts are missing from ~/dev/save-garage-vm-scripts.')


def _run(script, args=None, timeout=TIMEOUT):
    cmd = ['/bin/bash', str(script), *(args or [])]
    proc = subprocess.run(cmd, capture_output=True, text=True, timeout=timeout, cwd=str(SCRIPTS))
    out = ((proc.stdout or '') + ('\n' + proc.stderr if proc.stderr else '')).strip()
    if proc.returncode != 0:
        raise RuntimeError(out or ('%s failed' % script.name))
    return out


def last_pull():
    path = PULL_DIR / 'last-pull.json'
    if not path.is_file():
        return None
    try:
        data = json.loads(path.read_text('utf-8'))
    except (OSError, ValueError):
        return None
    folder = Path(data.get('macFolder') or '')
    if not folder.is_dir():
        return None
    return data


def zip_batch(folder):
    folder = Path(folder)
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, 'w', compression=zipfile.ZIP_DEFLATED) as zf:
        for path in sorted(folder.rglob('*')):
            if path.is_file():
                zf.write(path, path.relative_to(folder).as_posix())
    return buf.getvalue()


def start(action, confirm=None, after_pull=None, before_send=None):
    _scripts_ready()
    if action not in ('pull', 'send'):
        raise RuntimeError('Unknown Xbox VM action.')
    if action == 'send' and confirm != CONFIRM:
        raise RuntimeError('Send-back needs the confirmation SEND TO XBOX. Nothing was sent.')
    with _LOCK:
        if _JOB['status'] == 'running':
            raise RuntimeError('An Xbox VM task is already running.')
        _JOB.update(status='running', action=action, stage='starting', error=None, log='', result=None, started=time.time())

    def work():
        try:
            if action == 'pull':
                _set(stage='pulling')
                log = _run(PULL)
                info = last_pull()
                if not info:
                    raise RuntimeError('The pull finished, but the Mac save folder was not written.')
                result = {'batch': info.get('batch'), 'macFolder': info.get('macFolder'), 'log': log}
                if after_pull:
                    _set(stage='opening', log=log)
                    result.update(after_pull(info) or {})
                _set(status='done', stage='done', log=log, result=result, error=None)
            else:
                _set(stage='sending')
                if before_send:
                    before_send()
                info = last_pull()
                args = ['--confirm', CONFIRM]
                if info and info.get('batch'):
                    args += ['--batch', info['batch']]
                if info and info.get('macFolder'):
                    args += ['--from', info['macFolder']]
                log = _run(SEND, args)
                _set(status='done', stage='done', log=log, result={'sent': True, 'log': log}, error=None)
        except Exception as e:
            _set(status='error', stage='error', error=str(e), result=None)

    threading.Thread(target=work, name='xbox-vm-' + action, daemon=True).start()
    return public()
