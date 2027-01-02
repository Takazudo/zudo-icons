"""Build a disposable site for local tests only. Never touch production outputs."""
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
from unittest.mock import patch

root = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(root / 'tools'))
import expansion_740
import generate


def build():
    previous, _, proposal = expansion_740.pending()
    proposal.inventory()
    with patch.object(generate, 'successor', return_value=(proposal.subjects, previous | proposal.cells)), \
            patch.object(generate, 'package_ids', return_value=list(proposal.subjects)):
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
