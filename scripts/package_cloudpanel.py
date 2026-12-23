"""Build the small, data-free archive for CloudPanel's File Manager."""

from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile


root = Path(__file__).resolve().parents[1]
destination = root / 'dist' / 'mowapp-cloudpanel.zip'
files = [
    *sorted((root / 'app').glob('*.py')),
    *sorted(path for path in (root / 'web').rglob('*') if path.is_file()),
    root / 'requirements.txt',
]
destination.parent.mkdir(exist_ok=True)
with ZipFile(destination, 'w', ZIP_DEFLATED) as archive:
    for path in files:
        archive.write(path, path.relative_to(root).as_posix())
print(destination)
