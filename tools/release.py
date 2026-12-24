"""Shared release helpers. No release or network operations."""
import hashlib
import json
import tarfile

NAME = '@takazudo/zudo-icons'


def require(value, reason):
    if not value:
        raise ValueError(reason)


def unique(pairs):
    obj = dict(pairs)
    require(len(obj) == len(pairs), 'ambiguous JSON')
    return obj


def parse(raw):
    return json.loads(raw, object_pairs_hook=unique)


def digest(raw):
    return hashlib.sha256(raw).hexdigest()


def inventory(path):
    files = {}
    with tarfile.open(path, 'r:gz') as archive:
        for member in archive:
            name = member.name.removeprefix('package/')
            require(member.isfile() and name != member.name and name not in files
                    and not {'', '.', '..'}.intersection(name.split('/')), 'invalid member')
            data = archive.extractfile(member).read()
            require(data.strip(), 'empty member')
            files[name] = dict(bytes=len(data), sha256=digest(data))
            if name == 'package.json':
                manifest = parse(data)
    require('package.json' in files, 'missing manifest')
    return files, manifest
