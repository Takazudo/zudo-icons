"""Build a disposable site for local tests only. Never touch production outputs."""
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
from unittest.mock import patch

root = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(root / 'tools'))
import generate


def build():
    legacy, proposal = generate.inspect_tree()
    proposal.inventory()
    with patch.object(generate, 'successor', return_value=(proposal.subjects, legacy | proposal.cells)):
        files = generate.compile_package()
    target = Path(tempfile.mkdtemp(prefix='zudo-site-fixture-'))
    print('TEST ONLY, unadmitted site:', target, flush=True)
    generate.write_package(files, target / 'dist')
    shutil.copytree(root / 'site', target / 'site')
    for name in ('LICENSE', 'package.json', 'node_modules', 'contract', 'tools'):
        (target / name).symlink_to(root / name)
    subprocess.run(['node', 'site/build.js'], cwd=target, check=True)


if __name__ == '__main__':
    build()
