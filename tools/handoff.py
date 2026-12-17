"""In-memory CMS rehearsal only. No user-supplied keys or output paths."""
import base64
import io
import json
from pathlib import Path
import subprocess
import tempfile
import zipfile

from release import digest, require

OPENSSL = '/usr/bin/openssl'
VERSIONS = {'OpenSSL 3.5.7 9 Jun 2026', 'OpenSSL 3.0.13 30 Jan 2024'}
ROLES = ('reviewer', 'publisher')
REPORTS = ('browser.json', 'dry-run.json', 'imports.json', 'pack.json')
LIMIT = 16 * 1024 * 1024


def openssl(*args, data=b''):
    # Never forward private material, decrypted prefixes or provider diagnostics.
    result = subprocess.run([OPENSSL, *args], input=data, capture_output=True,
                            env={'LC_ALL': 'C'}, timeout=60)
    require(result.returncode == 0, 'OpenSSL rejected ' + args[0])
    return result.stdout


def provider():
    version = openssl('version').decode().strip()
    require(version in {f'{v} (Library: {v})' for v in VERSIONS}, 'unsupported OpenSSL')
    return version


def fixture(folder, role):
    cert, key = folder / (role + '.pem'), folder / (role + '.key')
    openssl('req', '-new', '-x509', '-newkey', 'rsa:3072', '-noenc', '-days', '1',
            '-subj', '/CN=fixture-' + role, '-addext', 'keyUsage=critical,keyEncipherment',
            '-addext', 'basicConstraints=critical,CA:FALSE', '-out', cert, '-keyout', key)
    return cert, key


def identity(cert):
    der = openssl('x509', '-in', cert, '-outform', 'DER')
    public = openssl('x509', '-in', cert, '-pubkey', '-noout', '-checkend', '0')
    spki = openssl('pkey', '-pubin', '-outform', 'DER', data=public)
    return digest(der), digest(spki)


def seal(clear, certs, pins):
    require(set(certs) == set(pins) == set(ROLES), 'recipient set')
    identities = {role: identity(certs[role]) for role in ROLES}
    require(identities == pins and all(len(set(column)) == 2
            for column in zip(*identities.values())), 'recipient pin')
    args = []
    for role in ROLES:
        args.extend(['-recip', certs[role], '-keyopt', 'rsa_padding_mode:oaep',
                     '-keyopt', 'rsa_oaep_md:sha256', '-keyopt', 'rsa_mgf1_md:sha256'])
    return openssl('cms', '-encrypt', '-binary', '-aes-256-gcm', '-outform', 'DER',
                   *args, data=clear)


def decrypt(cipher, recipient):
    cert, key = recipient
    return openssl('cms', '-decrypt', '-binary', '-inform', 'DER',
                   '-recip', cert, '-inkey', key, data=cipher)


def receive(cipher, expected_digest, recipient, expected, pins):
    # GCM covers content. Compare the whole DER too, including recipient metadata.
    require(digest(cipher) == expected_digest, 'envelope drift')
    inspect(decrypt(cipher, recipient), expected, pins)


def encode(value):
    return (json.dumps(value, sort_keys=True) + '\n').encode()


def inventory(files, pins):
    require(set(files) == {*REPORTS, 'candidate.tgz', 'receipt.json', 'notes/0.1.0.md'},
            'file set')
    require(all(type(data) is bytes and 0 < len(data) <= LIMIT for data in files.values())
            and sum(map(len, files.values())) <= LIMIT, 'size')
    return encode(dict(format='offline-cms-v1', recipients=pins, files={
        name: dict(bytes=len(data), sha256=digest(data)) for name, data in files.items()
    }))


def archive(files, manifest):
    stream = io.BytesIO()
    with zipfile.ZipFile(stream, 'w', allowZip64=False) as bundle:
        for name, data in sorted(files.items()):
            bundle.writestr(zipfile.ZipInfo(name), data)
        bundle.writestr(zipfile.ZipInfo('manifest.json'), manifest)
    return stream.getvalue()


def inspect(clear, expected, pins):
    # Rebuild the only accepted encoding. Never extract attacker-controlled paths.
    require(len(clear) <= LIMIT + 65536, 'bundle size')
    canonical = archive(expected, inventory(expected, pins))
    require(clear == canonical, 'bundle mismatch')
    with zipfile.ZipFile(io.BytesIO(clear)) as bundle:
        for name, data in expected.items():
            require(bundle.read(name) == data, 'member mismatch')


def bind_fixture(cipher, files, pins, state, signature=None):
    """Each call reconstructs independently. Only a test signature crosses back."""
    def b64(data):
        return base64.b64encode(data).decode('ascii')

    request = dict(commit=state['commit'], tree=state['tree'], recipients=pins,
                   envelope=b64(cipher), manifest=b64(inventory(files, pins)),
                   notes=b64(files['notes/0.1.0.md']), pack=b64(files['candidate.tgz']),
                   reports={k: b64(files[k]) for k in REPORTS})
    if signature is None:
        request.update(operation='sign-fixture')
    else:
        require(len(signature) == 64, 'invalid signature length')
        request.update(operation='verify-fixture', signature=b64(signature))
    result = subprocess.run(['node', 'tools/bind-fixture.js'], input=encode(request),
                            capture_output=True, timeout=30)
    require(result.returncode == 0 and len(result.stdout) == (64 if signature is None else 0),
            'fixture signature rejected')
    return result.stdout


def rehearse(pack, notes, reports, state, receipt):
    require(digest(pack) == state['sha256'] and len(pack) == state['packed']
            and digest(notes) == state['notes'] and receipt == encode(state)
            and set(reports) == set(REPORTS)
            and {k: digest(v) for k, v in reports.items()} == state['reports'],
            'stale handoff inputs')
    files = dict(reports, **{'candidate.tgz': pack, 'notes/0.1.0.md': notes,
                            'receipt.json': receipt})
    version = provider()
    with tempfile.TemporaryDirectory() as tmp:
        pairs = {role: fixture(Path(tmp), role) for role in ROLES}
        certs = {role: pair[0] for role, pair in pairs.items()}
        pins = {role: identity(cert) for role, cert in certs.items()}
        cipher = seal(archive(files, inventory(files, pins)), certs, pins)
        signature = bind_fixture(cipher, files, pins, state)
        expected_digest = digest(cipher)
        for role in ROLES:
            bind_fixture(cipher, files, pins, state, signature)
            receive(cipher, expected_digest, pairs[role], files, pins)
    print('CMS fixture handoff verified:', version, 'both recipients, signed fixture, 7 files + manifest')
