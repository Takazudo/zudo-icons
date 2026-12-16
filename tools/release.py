"""Single-package release gates. No build or dependency install in privileged jobs."""
import base64
import hashlib
import io
import json
import os
from pathlib import Path
import re
import subprocess
import tarfile
from urllib.error import HTTPError
from urllib.request import urlopen
import zipfile

REPO = 'Takazudo/zudo-icons'
NAME = '@takazudo/zudo-icons'
REGISTRY = 'https://registry.npmjs.org/'
SEED = '0.0.0-seed.0'
STABLE = r'(?:0|[1-9][0-9]*)(?:\.(?:0|[1-9][0-9]*)){2}'
ENV = os.environ


def require(ok, reason):
    if not ok:
        raise ValueError(reason)


def unique(pairs):
    obj = dict(pairs)
    require(len(obj) == len(pairs), 'duplicate JSON key')
    return obj


def parse(data):
    return json.loads(data, object_pairs_hook=unique)


def api(path, **fields):
    args = ['gh', 'api', f'repos/{REPO}/{path}']
    if fields:
        args += ['--method', 'POST', '--input', '-']
    data = subprocess.check_output(args, input=json.dumps(fields).encode() if fields else None)
    return data if path.endswith('/zip') else parse(data)


def source(sha):
    require(re.fullmatch('[0-9a-f]{40}', sha) and
            ENV['GITHUB_REPOSITORY'] == REPO and ENV['GITHUB_REF'] == 'refs/heads/main'
            and ENV['GITHUB_SHA'] == sha and ENV['GITHUB_EVENT_NAME'] == 'workflow_dispatch'
            and subprocess.check_output(['git', 'rev-parse', 'HEAD']).decode().strip() == sha
            and api('git/ref/heads/main')['object']['sha'] == sha, 'stale or wrong source')
    subprocess.run(['git', 'diff', '--exit-code', 'HEAD'], check=True)


def successful(run_id, sha, workflow, event, job):
    require(re.fullmatch('[1-9][0-9]*', run_id), 'invalid run ID')
    path = f'actions/runs/{run_id}'
    run = api(path)
    require(run['id'] == int(run_id) and run['head_sha'] == sha and
            run['head_repository']['full_name'] == REPO and run['head_branch'] == 'main'
            and run['event'] == event and run['path'] == f'.github/workflows/{workflow}.yml'
            and run['run_attempt'] == 1 and run['conclusion'] == 'success', 'wrong run')
    jobs = api(path + '/attempts/1/jobs?per_page=100')
    require(jobs['total_count'] == len(jobs['jobs']), 'incomplete job list')
    executed, = [j for j in jobs['jobs'] if j['name'] == job]
    require(executed['conclusion'] == 'success' and executed['head_sha'] == sha,
            'missing successful job')


def integrity(data):
    return 'sha512-' + base64.b64encode(hashlib.sha512(data).digest()).decode()


def receipt(data, version, sha, ci, run):
    with tarfile.open(fileobj=io.BytesIO(data), mode='r:gz') as tar:
        member, = [m for m in tar if m.name == 'package/package.json']
        package = parse(tar.extractfile(member).read())
        require(package['name'] == NAME and package['version'] == version, 'wrong package')
        if version != SEED:
            subjects = [parse(line)['id'] for line in Path('contract/subjects.jsonl').read_text().splitlines()]
            families = {p.stem for p in Path('contract/originals').glob('*.jsonl')}
            require(len(families) == 10 and len(subjects) == 240 and
                    {m.name for m in tar.getmembers() if m.name.endswith('.svg')} ==
                    {f'package/styles/{f}/icons/{key}.svg' for f in families for key in subjects},
                    'incomplete stable catalog')
    if version != SEED:
        require(re.fullmatch(STABLE, version) and package.get('private', False) is False,
                'public stable build required')
    return dict(package=NAME, version=version, sha=sha, ci=ci, run=run,
                integrity=integrity(data), sha256=hashlib.sha256(data).hexdigest())


def unpack(blob, digest, version, sha, ci, run):
    require(hashlib.sha256(blob).hexdigest() == digest, 'artifact digest mismatch')
    with zipfile.ZipFile(io.BytesIO(blob)) as archive:
        require(sorted(archive.namelist()) == ['receipt.json', 'seed.tgz'], 'ambiguous evidence')
        data = archive.read('seed.tgz')
        expected = receipt(data, version, sha, ci, run)
        require(expected['sha256'] == Path('contract/seed.sha256').read_text().strip(), 'pack pin')
        require(parse(archive.read('receipt.json')) == expected, 'receipt mismatch')
    return data, expected


def admitted(version, sha, ci, run, digest):
    successful(run, sha, 'release', 'workflow_dispatch', 'rehearse')
    listing = api(f'actions/runs/{run}/artifacts')
    require(listing['total_count'] == 1, 'expected one artifact')
    artifact, = listing['artifacts']
    require(artifact['name'] == f'package-{run}' and not artifact['expired']
            and artifact['digest'] == 'sha256:' + digest, 'invalid artifact')
    blob = api(f"actions/artifacts/{artifact['id']}/zip")
    return unpack(blob, digest, version, sha, ci, run)


def read_url(url):
    with urlopen(url, timeout=30) as response:
        require(response.url == url, 'unexpected redirect')
        return response.read()


def published(version, expected):
    try:
        metadata = parse(read_url(REGISTRY + '@takazudo%2fzudo-icons'))
    except HTTPError as error:
        if error.code == 404:
            return False
        raise
    require(metadata['name'] == NAME, 'registry package mismatch')
    row = metadata['versions'].get(version)
    if row is None:
        latest = metadata['dist-tags']['latest']
        require(re.fullmatch(STABLE, latest) and
                tuple(map(int, latest.split('.'))) < tuple(map(int, version.split('.'))),
                'would move latest backward')
        return False
    url = REGISTRY + f'{NAME}/-/zudo-icons-{version}.tgz'
    dist = row['dist']
    require(row['name'] == NAME and row['version'] == version and
            dist['integrity'] == expected and dist['tarball'] == url and
            integrity(read_url(url)) == expected and
            dist['attestations']['provenance']['predicateType'].startswith('https://slsa.dev/provenance/'),
            'existing version differs or lacks provenance')
    return True


def tag_state(tag, sha):
    refs = [r for r in api('git/matching-refs/tags/' + tag) if r['ref'] == 'refs/tags/' + tag]
    if not refs:
        return False
    ref, = refs
    require(ref['object']['type'] == 'commit' and ref['object']['sha'] == sha, 'tag conflict')
    return True


def draft_state(tag, sha, body):
    releases = api('releases?per_page=100')
    require(len(releases) < 100, 'paginate releases before proceeding')
    matches = [r for r in releases if r['tag_name'] == tag]
    if not matches:
        return False
    release, = matches
    require(release['draft'] and not release['prerelease'] and release['target_commitish'] == sha
            and release['name'] == tag and release['body'].replace('\r\n', '\n') == body,
            'draft differs')
    print(release['html_url'])
    return True


def main():
    stage, version, sha, ci = (ENV[k] for k in ('STAGE', 'VERSION', 'SOURCE', 'CI_RUN'))
    require(stage in ('rehearse', 'admit', 'tag', 'draft', 'publish', 'verify'), 'unknown operation')
    source(sha)
    successful(ci, sha, 'contract', 'push', 'icon-contract')
    if stage == 'rehearse':
        run = ENV['GITHUB_RUN_ID']
        data = Path('evidence/seed.tgz').read_bytes()
        record = receipt(data, version, sha, ci, run)
        require(record['sha256'] == Path('contract/seed.sha256').read_text().strip(), 'pack pin')
        Path('evidence/receipt.json').write_text(json.dumps(record, sort_keys=True) + '\n')
        print(record)
        return
    run, digest = ENV['REHEARSAL'], ENV['DIGEST']
    data, record = admitted(version, sha, ci, run, digest)
    print(record)
    if stage == 'admit':
        return
    if stage == 'verify':
        require(re.fullmatch(STABLE, version) and published(version, record['integrity']),
                'registry readback pending')
        print('Verified exact registry version, bytes and provenance metadata')
        return
    require(re.fullmatch(STABLE, version) and ENV['CONFIRM'] == f'{stage} {NAME}@{version}',
            'stable version and exact approval required')
    notes = [Path(f'releases/{version}.{lang}.md').read_text().strip() for lang in ('en', 'ja')]
    require(all(notes), 'both release notes required')
    body = '\n\n'.join(notes + [f'Source {sha}', f'Rehearsal {run}', f'Artifact SHA-256 {digest}',
                                record['integrity']])
    tag = 'v' + version
    exists = tag_state(tag, sha)
    if stage == 'tag':
        if not exists:
            require(not published(version, record['integrity']), 'untracked existing version')
            source(sha)
            api('git/refs', ref='refs/tags/' + tag, sha=sha)
        require(tag_state(tag, sha), 'tag readback')
        return
    require(exists, 'missing tag')
    draft = draft_state(tag, sha, body)
    if stage == 'draft':
        if not draft:
            source(sha)
            api('releases', tag_name=tag, target_commitish=sha, name=tag, body=body, draft=True)
        require(draft_state(tag, sha, body), 'draft readback')
        return
    require(draft, 'reviewed draft required')
    if published(version, record['integrity']):
        print('Already published with matching integrity and provenance metadata')
        return
    require(not ENV.get('NODE_AUTH_TOKEN') and not ENV.get('NPM_TOKEN')
            and ENV.get('ACTIONS_ID_TOKEN_REQUEST_URL'), 'OIDC required')
    path = Path(ENV['RUNNER_TEMP']) / 'release.tgz'
    path.write_bytes(data)
    source(sha)
    subprocess.run(['npm', 'publish', str(path), '--registry', REGISTRY, '--access', 'public',
                    '--provenance', '--ignore-scripts', '--tag', 'latest'], check=True,
                   cwd=path.parent, env={k: v for k, v in ENV.items() if k != 'GH_TOKEN'})
    require(published(version, record['integrity']), 'registry readback pending')


if __name__ == '__main__':
    main()
