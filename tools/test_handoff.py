"""Only synthetic data and temporary, independently generated test keys."""
import json
import re
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

import handoff as h


class Handoff(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        h.provider()
        tmp = tempfile.TemporaryDirectory()
        cls.addClassCleanup(tmp.cleanup)
        cls.pairs = {r: h.fixture(Path(tmp.name), r) for r in h.ROLES}
        cls.certs = {r: v[0] for r, v in cls.pairs.items()}
        cls.pins = {r: h.identity(v) for r, v in cls.certs.items()}
        cls.files = {name: name.encode() for name in
                     (*h.REPORTS, 'receipt.json', 'candidate.tgz', 'notes/0.1.0.md')}
        cls.manifest = h.inventory(cls.files, cls.pins)
        cls.clear = h.archive(cls.files, cls.manifest)
        cls.cipher = h.seal(cls.clear, cls.certs, cls.pins)

    def test_provider(self):
        with patch.object(h, 'openssl', return_value=b'OpenSSL unknown'):
            self.assertRaises(ValueError, h.provider)
        description = h.openssl('cms', '-cmsout', '-print', '-inform', 'DER', data=self.cipher)
        self.assertIn(b'id-smime-ct-authEnvelopedData', description)
        self.assertIn(b'aes-256-gcm', description)
        self.assertEqual(description.count(b'rsaesOaep'), 2)
        for params in description.split(b'rsaesOaep')[1:]:
            params = params.split(b'encryptedKey:', 1)[0]
            self.assertEqual(re.findall(rb'OBJECT +:(\w+)', params),
                             [b'sha256', b'mgf1', b'sha256'])
        for pair in self.pairs.values():
            h.receive(self.cipher, h.digest(self.cipher), pair, self.files, self.pins)

    def test_signed_boundary(self):
        state = dict(commit='a' * 40, tree='b' * 40)
        signature = h.bind_fixture(self.cipher, self.files, self.pins, state)
        h.bind_fixture(self.cipher, self.files, self.pins, state, signature)
        changed = {**self.files, 'candidate.tgz': b'changed'}
        swapped = dict(zip(h.ROLES, reversed(list(self.pins.values()))))
        for cipher, files, pins in [(self.cipher[:-1], self.files, self.pins),
                                    (self.cipher, changed, self.pins),
                                    (self.cipher, self.files, swapped)]:
            self.assertRaisesRegex(ValueError, 'signature rejected', h.bind_fixture,
                                   cipher, files, pins, state, signature)

    def test_tamper(self):
        pair = self.pairs['reviewer']
        for index in (-1, -50):
            changed = bytearray(self.cipher)
            changed[index] ^= 1
            self.assertRaises(ValueError, h.decrypt, bytes(changed), pair)
        self.assertRaises(ValueError, h.receive, self.cipher + b'x', h.digest(self.cipher),
                          pair, self.files, self.pins)

    def test_recipients(self):
        a, b = self.certs.values()
        for certs in ({'reviewer': a}, dict(reviewer=b, publisher=a),
                      dict(self.certs, other=a), dict.fromkeys(h.ROLES, a)):
            self.assertRaises(ValueError, h.seal, self.clear, certs, self.pins)
        self.assertRaises(ValueError, h.seal, self.clear, dict.fromkeys(h.ROLES, a),
                          dict.fromkeys(h.ROLES, h.identity(a)))
        with tempfile.TemporaryDirectory() as tmp:
            other = h.fixture(Path(tmp), 'outsider')
            self.assertRaises(ValueError, h.decrypt, self.cipher, other)

    def reject_authenticated(self, clear):
        cipher = h.seal(clear, self.certs, self.pins)
        self.assertRaisesRegex(ValueError, 'bundle mismatch', h.receive, cipher,
                               h.digest(cipher), self.pairs['reviewer'], self.files, self.pins)

    def test_inventory(self):
        for name in ('../receipt.json', '/receipt.json', 'extra'):
            self.reject_authenticated(h.archive({**self.files, name: b'x'}, self.manifest))
        with self.assertWarns(UserWarning):
            duplicate = h.archive(dict(self.files, **{'manifest.json': b'x'}), self.manifest)
        self.reject_authenticated(duplicate)
        for size in (0, -1, True, h.LIMIT + 1):
            bad = json.loads(self.manifest)
            bad['files']['pack.json']['bytes'] = size
            self.reject_authenticated(h.archive(self.files, h.encode(bad)))
        for name in self.files:
            stale = {**self.files, name: b'older attempt'}
            self.reject_authenticated(h.archive(stale, h.inventory(stale, self.pins)))
            self.assertRaises(ValueError, h.inventory, {**self.files, name: b''}, self.pins)


if __name__ == '__main__':
    unittest.main()
