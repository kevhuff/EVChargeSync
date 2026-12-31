"""ChargeSync cloud wrapper. Linux only; private dashboard via SSH forwarding."""
import argparse
import asyncio
import getpass
import json
import logging
import os
from pathlib import Path
import re
import signal
import ssl
import stat
import tempfile
import time

import aiohttp
from pycync import Auth, Cync, User
from pycync.exceptions import AuthFailedError
import chargesync as core

ROOT = Path(__file__).resolve().parent
SECRET_DIR = ROOT / 'private'
SECRET_FILE = SECRET_DIR / 'credentials.json'
USER_FIELDS = ('access_token', 'refresh_token', 'authorize', 'user_id', 'expires_at')

class Reauthorize(Exception):
    pass


def ensure_private():
    SECRET_DIR.mkdir(mode=0o700, exist_ok=True)
    if SECRET_DIR.is_symlink() or SECRET_DIR.stat().st_uid != os.getuid():
        raise RuntimeError('Invalid private directory')
    SECRET_DIR.chmod(0o700)


def save_credentials(config):
    ensure_private()
    fd, tmp = tempfile.mkstemp(prefix='.session-', dir=SECRET_DIR)
    try:
        with os.fdopen(fd, 'w') as f:
            json.dump(config, f)
            f.flush()
            os.fsync(f.fileno())
        os.replace(tmp, SECRET_FILE)
    finally:
        if os.path.exists(tmp):
            os.unlink(tmp)


def load_credentials():
    ensure_private()
    if not SECRET_FILE.exists():
        raise Reauthorize('Run cloud.py configure over SSH first.')
    if SECRET_FILE.is_symlink() or SECRET_FILE.stat().st_uid != os.getuid():
        raise Reauthorize('Invalid session file ownership.')
    if stat.S_IMODE(SECRET_FILE.stat().st_mode) != 0o600:
        raise Reauthorize('Session file must have permissions 600.')
    try:
        d = json.loads(SECRET_FILE.read_text())
        assert re.fullmatch(r'[A-HJ-NPR-Z0-9]{17}', d['vin'])
        assert d['tessie_token']
        assert all(k in d['cync'] for k in USER_FIELDS)
    except (ValueError, KeyError, TypeError, AssertionError):
        raise Reauthorize('Invalid stored session; run configure again.') from None
    return d


def persist_user(config, user):
    fields = {k: getattr(user, k) for k in USER_FIELDS}
    if config.get('cync') != fields or not SECRET_FILE.exists():
        config['cync'] = fields
        save_credentials(config)


async def close_cync(cync):
    try:
        await asyncio.wait_for(cync.shut_down(), 12)
    except Exception:
        print('Cync shutdown not confirmed.', flush=True)


async def configure():
    print('ChargeSync cloud setup. Stop the old PC app and close Cync first.', flush=True)
    print('Tessie token and Cync session tokens will be stored on this VM in a 0600 file. Cync password and verification code will NOT be stored.', flush=True)
    if input('Type CONFIGURE to continue: ').strip().upper() != 'CONFIGURE':
        return
    vin = input('Vehicle VIN: ').strip().upper()
    if not re.fullmatch(r'[A-HJ-NPR-Z0-9]{17}', vin):
        raise ValueError('Invalid VIN')
    token = getpass.getpass('Tessie API token (hidden): ').strip()
    email = input('Cync email: ').strip()
    password = getpass.getpass('Cync password (hidden): ')
    if not all((token, email, password)):
        raise ValueError('Missing credentials')
    timeout = aiohttp.ClientTimeout(total=30)
    async with aiohttp.ClientSession(timeout=timeout) as ts, aiohttp.ClientSession(timeout=timeout) as cs:
        source = core.TessieSource(ts, vin, token)
        state = await source.read()
        print('Tessie connected. Last reported state:', state['raw'], flush=True)
        auth = await core.cync_login(cs, email, password)
        del password
        print('[Cync 3/3] Opening device connection...', flush=True)
        cync = await asyncio.wait_for(Cync.create(auth=auth, ssl_context=ssl.create_default_context()), 60)
        try:
            core.find_target(cync)
            config = {'vin': vin, 'tessie_token': token}
            persist_user(config, cync.get_logged_in_user())
            print('Tesla light found. Session saved. No lighting command sent. Ready to start service.', flush=True)
        finally:
            await close_cync(cync)


async def refresh_loop(cync, config):
    while True:
        user = cync.get_logged_in_user()
        try:
            if user.expires_at - time.time() < 3600:
                user = await asyncio.wait_for(cync.refresh_credentials(), 60)
                persist_user(config, user)
                print('Cync session refreshed.', flush=True)
            else:
                persist_user(config, user)
        except AuthFailedError:
            raise Reauthorize('Cync rejected the saved session. Stop service and run configure again.') from None
        await asyncio.sleep(30)


async def run(port):
    config = load_credentials()
    timeout = aiohttp.ClientTimeout(total=30)
    async with aiohttp.ClientSession(timeout=timeout) as ts, aiohttp.ClientSession(timeout=timeout) as cs:
        source = core.TessieSource(ts, config['vin'], config['tessie_token'])
        try:
            state = await source.read()
        except RuntimeError as e:
            if str(e) in ('Tessie HTTP 401', 'Tessie HTTP 403'):
                raise Reauthorize('Tessie rejected the saved token. Run configure again.') from None
            raise
        print('Tessie connected. Last reported state:', state['raw'], flush=True)
        u = config['cync']
        user = User(u['access_token'], u['refresh_token'], u['authorize'], u['user_id'], expires_at=u['expires_at'])
        auth = Auth(cs, user=user)
        try:
            cync = await asyncio.wait_for(Cync.create(auth=auth, ssl_context=ssl.create_default_context()), 60)
        except AuthFailedError:
            raise Reauthorize('Cync rejected the saved session. Run configure again.') from None
        try:
            core.find_target(cync)
            persist_user(config, cync.get_logged_in_user())
            print('Tesla light found. Starting sync.', flush=True)
            core.LIVE = True
            stop = asyncio.Event()
            loop = asyncio.get_running_loop()
            for sig in (signal.SIGTERM, signal.SIGINT):
                loop.add_signal_handler(sig, stop.set)
            import mobile
            core.devices=['Cync · Tesla light']
            tasks = [asyncio.create_task(mobile.serve()),asyncio.create_task(core.serve(source, cync, port, False)),
                     asyncio.create_task(refresh_loop(cync, config)),
                     asyncio.create_task(stop.wait())]
            try:
                done, pending = await asyncio.wait(tasks, return_when=asyncio.FIRST_COMPLETED)
                for t in done:
                    t.result()
            finally:
                for t in tasks:
                    if not t.done():
                        t.cancel()
                await asyncio.gather(*tasks, return_exceptions=True)
        finally:
            await close_cync(cync)


if __name__ == '__main__':
    os.umask(0o077)
    # Avoid raw HTTP diagnostics from unofficial provider libraries in journal.
    logging.getLogger('pycync').setLevel(logging.CRITICAL + 1)
    p = argparse.ArgumentParser()
    p.add_argument('action', choices=('configure', 'run'))
    p.add_argument('--port', type=int, default=8765)
    args = p.parse_args()
    try:
        asyncio.run(configure() if args.action == 'configure' else run(args.port))
    except Reauthorize as e:
        print(str(e), flush=True)
        raise SystemExit(78)
    except core.StartupFailure as e:
        print(str(e), flush=True)
        raise SystemExit(1)
    except KeyboardInterrupt:
        pass
    except Exception as e:
        print('ChargeSync failed:', type(e).__name__, flush=True)
        raise SystemExit(1)
