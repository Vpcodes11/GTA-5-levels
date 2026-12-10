"""Install the optional daylight benchmark assets from the pinned Poly Haven files."""
from concurrent.futures import ThreadPoolExecutor
from hashlib import md5
from json import loads
from pathlib import Path
from urllib.request import Request, urlopen

dest = Path(__file__).resolve().parents[2] / 'assets' / 'daylight-fidelity'
manifest = loads((dest / 'manifest.json').read_text())


def install(entry):
    name, spec = entry
    path = dest / name
    if path.exists() and md5(path.read_bytes()).hexdigest() == spec['md5']:
        return name
    request = Request(spec['url'], headers={'User-Agent': 'SunreachBay/1.0 (optional CC0 graphics benchmark)'})
    with urlopen(request, timeout=35) as response:
        blob = response.read(spec['size'] + 1)
    if len(blob) != spec['size'] or md5(blob).hexdigest() != spec['md5']:
        raise ValueError(f'{name}: source checksum mismatch')
    tmp = path.with_suffix(path.suffix + '.partial')
    tmp.write_bytes(blob)
    tmp.replace(path)
    return name


if __name__ == '__main__':
    with ThreadPoolExecutor(max_workers=4) as workers:
        for filename in workers.map(install, manifest.items()):
            print(filename)
