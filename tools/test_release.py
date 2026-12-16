"""Local-only release fixtures run after the package tests."""
import hashlib
import io
import json
from pathlib import Path
import unittest
from unittest.mock import patch
import zipfile

import release as r

SHA = 'a' * 40
ARGS = (r.SEED, SHA, '12', '34')
DATA = Path('evidence/seed.tgz').read_bytes()
RECORD = r.receipt(DATA, *ARGS)


def bundle(record, data=DATA, extra=False):
    out = io.BytesIO()
    with zipfile.ZipFile(out, 'w') as z:
        z.writestr('receipt.json', record)
        z.writestr('seed.tgz', data)
        if extra:
            z.writestr('other/receipt.json', record)
    blob = out.getvalue()
    return blob, hashlib.sha256(blob).hexdigest()


class Gates(unittest.TestCase):
    def test_receipt(self):
        raw = json.dumps(RECORD)
        blob, digest = bundle(raw)
        self.assertEqual(r.unpack(blob, digest, *ARGS), (DATA, RECORD))
        for case in [(blob, '0' * 64), bundle('{}'), bundle(raw, extra=True),
                     bundle(raw.replace(SHA, 'b' * 40)), bundle(raw, DATA + b'x'),
                     bundle('{"run":"34",' + raw[1:])]:
            with self.assertRaises(ValueError):
                r.unpack(*case, *ARGS)
        with self.assertRaises(ValueError):
            r.unpack(blob, digest, '0.1.0', *ARGS[1:])

    @patch.dict(r.ENV, GITHUB_REPOSITORY=r.REPO, GITHUB_REF='refs/heads/main',
                GITHUB_SHA=SHA, GITHUB_EVENT_NAME='workflow_dispatch')
    @patch.object(r.subprocess, 'check_output', return_value=SHA.encode())
    @patch.object(r, 'api', return_value={'object': {'sha': 'b' * 40}})
    def test_stale_main(self, api, head):
        with self.assertRaisesRegex(ValueError, 'stale'):
            r.source(SHA)

    @patch.object(r, 'api')
    def test_job_execution(self, api):
        run = dict(id=12, head_sha=SHA, head_repository=dict(full_name=r.REPO),
                   head_branch='main', event='push', path='.github/workflows/contract.yml',
                   run_attempt=1, conclusion='success')
        job = dict(name='icon-contract', head_sha=SHA, conclusion='success')
        for jobs in [[], [job, job], [dict(job, conclusion='skipped')]]:
            api.side_effect = [run, dict(total_count=len(jobs), jobs=jobs)]
            with self.assertRaises(ValueError):
                r.successful('12', SHA, 'contract', 'push', 'icon-contract')

    @patch.object(r, 'api')
    def test_tag_recovery(self, api):
        tag = 'v0.1.0'
        api.return_value = []
        self.assertFalse(r.tag_state(tag, SHA))
        api.return_value = [dict(ref='refs/tags/' + tag, object=dict(type='commit', sha=SHA))]
        self.assertTrue(r.tag_state(tag, SHA))
        with self.assertRaises(ValueError):
            r.tag_state(tag, 'b' * 40)

    @patch.object(r, 'read_url')
    def test_registry(self, read):
        version = '0.1.0'
        dist = dict(integrity=r.integrity(DATA),
                    tarball=r.REGISTRY + r.NAME + '/-/zudo-icons-0.1.0.tgz',
                    attestations=dict(provenance=dict(predicateType='https://slsa.dev/provenance/v1')))
        row = dict(name=r.NAME, version=version, dist=dist)
        meta = json.dumps(dict(name=r.NAME, versions={version: row})).encode()
        read.side_effect = [meta, DATA, meta, b'different', TimeoutError()]
        self.assertTrue(r.published(version, dist['integrity']))
        with self.assertRaises(ValueError):
            r.published(version, dist['integrity'])
        with self.assertRaises(TimeoutError):
            r.published(version, dist['integrity'])

    @patch.dict(r.ENV, STAGE='publish', VERSION='0.1.0', SOURCE=SHA, CI_RUN='12',
                REHEARSAL='34', DIGEST='d' * 64, CONFIRM='publish @takazudo/zudo-icons@0.1.0')
    @patch.object(r, 'source')
    @patch.object(r, 'successful')
    @patch.object(r, 'admitted', return_value=(DATA, dict(RECORD, version='0.1.0')))
    @patch.object(Path, 'read_text', return_value='notes')
    @patch.object(r, 'tag_state', return_value=True)
    @patch.object(r, 'draft_state', return_value=True)
    @patch.object(r, 'published', return_value=True)
    @patch.object(r.subprocess, 'run')
    def test_no_republish(self, run, *mocks):
        r.main()
        run.assert_not_called()


if __name__ == '__main__':
    unittest.main()
