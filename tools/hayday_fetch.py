#!/usr/bin/env python3
"""Hay Day game data fetcher for Hay Day Production Calculator.

Downloads the game's own data tables (CSV) from Supercell's content server and decodes them,
so the calculator works from the exact numbers the game uses.
Every data table and every language file (localization/*.csv, all languages the game ships) is included.

How the game ships its data: every game version has a content hash. Under
  http://game-assets.haydaygame.com/<content hash>/fingerprint.json
there is a list of every data file of that version, and each file sits next to it.

Ways to tell the script which version to take (it tries them in this order):
  --fingerprint FILE   a fingerprint.json you already have
  --apk FILE           a Hay Day .apk / .xapk / .apks; fingerprint.json and the data files are read from inside it
                       (only files missing from the APK are downloaded)
  --hash SHA           the content hash itself (40 hex characters)
  (nothing)            ask the game server (game.haydaygame.com:9339) for the current version

Examples (Windows):
  py hayday_fetch.py
  py hayday_fetch.py --apk "C:\\Users\\me\\Downloads\\com.supercell.hayday.xapk"
  py hayday_fetch.py --hash 0123456789abcdef0123456789abcdef01234567

Output (folder hayday_data next to this script, or --out):
  csv\\...                     decoded, readable CSV files
  raw\\...                     the files exactly as downloaded
  fingerprint.json            the version's file list
  hayday_csv_<hash>.zip       all decoded CSV files in one zip: unzip its content into the database folder
                              of Hay Day Production Calculator (fingerprint.json, data/, localization/)

Needs only Python 3.8+. If some files are compressed with Zstandard and your Python is older than 3.14,
the script tells you to run:  py -m pip install zstandard
"""
import argparse, hashlib, io, json, lzma, os, re, socket, sys, time, urllib.request, zipfile, zlib

ASSETS = 'http://game-assets.haydaygame.com'
SERVER = ('game.haydaygame.com', 9339)
UA = {'User-Agent': 'Mozilla/5.0 (HayDayProductionCalculator data fetcher)'}


def log(*a):
    print(*a, flush=True)


def http_get(url, tries=3):
    for i in range(tries):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=30) as r:
                return r.read()
        except Exception as e:
            if i == tries - 1:
                raise
            time.sleep(1.5 * (i + 1))


# sound files the browser can play (the calculator uses one as its bell); FMOD .bank files are copied as they are
AUDIO_EXT = ('.ogg', '.mp3', '.wav', '.m4a', '.aac', '.opus', '.flac')


# ---------- 1. find the version ----------

class ApkFiles:
    """Every file under assets/ in an .apk, or in the .apk files packed inside an .xapk/.apks."""
    def __init__(self, path):
        self.zips = []
        def add(z):
            self.zips.append(z)
            for n in z.namelist():
                if n.lower().endswith('.apk'):
                    try: add(zipfile.ZipFile(io.BytesIO(z.read(n))))
                    except zipfile.BadZipFile: pass
        add(zipfile.ZipFile(path))
        self.index = {}; self.audio = {}
        for z in self.zips:
            for n in z.namelist():
                n2 = n.replace('\\', '/')
                if n2.startswith('assets/'): self.index.setdefault(n2[len('assets/'):], (z, n))
                if n2.lower().endswith(AUDIO_EXT) or (n2.lower().endswith('.bank') and '/audio/' in '/' + n2.lower()):
                    self.audio.setdefault(n2[len('assets/'):] if n2.startswith('assets/') else n2, (z, n))
    def get(self, name):
        hit = self.index.get(name)
        return hit[0].read(hit[1]) if hit else None


def fingerprint_from_apk(path):
    """Read assets/fingerprint.json from an .apk, or from the .apk files packed inside an .xapk/.apks."""
    def search(z):
        for n in z.namelist():
            if n.replace('\\', '/').endswith('assets/fingerprint.json'):
                return json.loads(z.read(n).decode('utf-8'))
        for n in z.namelist():
            if n.lower().endswith('.apk'):
                try:
                    fp = search(zipfile.ZipFile(io.BytesIO(z.read(n))))
                    if fp:
                        return fp
                except zipfile.BadZipFile:
                    pass
        return None
    with zipfile.ZipFile(path) as z:
        fp = search(z)
    if not fp:
        sys.exit('No assets/fingerprint.json inside ' + path)
    return fp


def ask_server(out, major, minor, build):
    """Send the client's first message (ClientHello, id 10100) and look for the current content hash,
    or for a compressed fingerprint, in the server's answer. The answer is saved for inspection."""
    payload = b''
    for v in (0, 0, major, minor, build):              # protocol, keyVersion, majorVersion, minorVersion, build
        payload += v.to_bytes(4, 'big')
    payload += b'\xff\xff\xff\xff'                      # contentHash: empty, so the server sends the current one
    payload += (2).to_bytes(4, 'big') + (2).to_bytes(4, 'big')   # deviceType, appStore
    msg = (10100).to_bytes(2, 'big') + len(payload).to_bytes(3, 'big') + (0).to_bytes(2, 'big') + payload
    data = b''
    try:
        with socket.create_connection(SERVER, timeout=15) as s:
            s.sendall(msg)
            s.settimeout(10)
            while True:
                try:
                    chunk = s.recv(65536)
                except socket.timeout:
                    break
                if not chunk:
                    break
                data += chunk
                if len(data) >= 7 and len(data) >= 7 + int.from_bytes(data[2:5], 'big'):
                    break
    except OSError as e:
        log('  could not reach the game server:', e)
        return None, None
    os.makedirs(out, exist_ok=True)
    open(os.path.join(out, 'server_answer.bin'), 'wb').write(data)
    if len(data) < 7:
        log('  the game server sent no answer')
        return None, None
    log(f'  server answered with message {int.from_bytes(data[:2], "big")}, {len(data)} bytes (saved as server_answer.bin)')
    # a zlib-compressed fingerprint anywhere in the answer
    for m in re.finditer(rb'\x78[\x01\x5e\x9c\xda]', data):
        try:
            txt = zlib.decompressobj().decompress(data[m.start():])
            fp = json.loads(txt.decode('utf-8'))
            if isinstance(fp, dict) and 'sha' in fp and 'files' in fp:
                return fp, None
        except Exception:
            pass
    text = data.decode('latin-1')
    urls = re.findall(r'https?://[\x21-\x7e]+', text)
    shas = re.findall(r'(?<![0-9a-f])[0-9a-f]{40}(?![0-9a-f])', text)
    for u in urls:
        log('  server mentions:', u)
    for sha in shas:
        log('  trying content hash from the server answer:', sha)
        try:
            return json.loads(http_get(f'{ASSETS}/{sha}/fingerprint.json')), None
        except Exception:
            pass
    return None, urls


# ---------- 2. decode Supercell data files ----------

def decode(data):
    """Return the readable bytes of one data file (plain, LZMA, Zstandard, with or without the 'SC' header)."""
    body = data
    if data[:2] == b'SC':
        ver = int.from_bytes(data[2:6], 'big'); off = 6
        if ver == 4:
            ver = int.from_bytes(data[6:10], 'big'); off = 10
        hlen = int.from_bytes(data[off:off + 4], 'big'); off += 4 + hlen
        body = data[off:]
        if b'START' in body:
            body = body[:body.index(b'START')]
    if body[:4] == b'\x28\xb5\x2f\xfd':
        try:
            from compression import zstd                     # Python 3.14+
            return zstd.decompress(body)
        except ImportError:
            try:
                import zstandard
                return zstandard.ZstdDecompressor().decompress(body, max_output_size=1 << 30)
            except ImportError:
                raise RuntimeError('Zstandard file: run  py -m pip install zstandard  and start again')
    if body[:4] == b'SCLZ':
        raise RuntimeError('LZHAM-compressed file, not supported')
    if len(body) > 13 and body[0] == 0x5d:
        for cand in (body[:9] + b'\x00' * 4 + body[9:], body):     # Supercell LZMA keeps a 4-byte size; also try the standard 8-byte one
            try:
                return lzma.LZMADecompressor(format=lzma.FORMAT_ALONE).decompress(cand)
            except lzma.LZMAError:
                pass
    return body                                              # already plain


# ---------- main ----------

def main():
    ap = argparse.ArgumentParser(description='Download and decode Hay Day data tables (CSV).')
    ap.add_argument('--fingerprint'); ap.add_argument('--apk'); ap.add_argument('--hash')
    ap.add_argument('--out', default=os.path.join(os.path.dirname(os.path.abspath(__file__)), 'hayday_data'))
    ap.add_argument('--all', action='store_true', help='download every file of the version, not only CSV')
    ap.add_argument('--client-version', default='1.0.0', help='major.minor.build sent to the game server')
    a = ap.parse_args()
    out = a.out
    os.makedirs(out, exist_ok=True)

    fp = None; base = ASSETS; apk = None
    if a.apk:
        apk = ApkFiles(a.apk)
    if a.fingerprint:
        fp = json.load(open(a.fingerprint, encoding='utf-8'))
    elif a.apk:
        log('reading fingerprint.json from', a.apk); fp = fingerprint_from_apk(a.apk)
    elif a.hash:
        log('downloading fingerprint.json for', a.hash); fp = json.loads(http_get(f'{ASSETS}/{a.hash}/fingerprint.json'))
    else:
        log('asking the game server for the current version…')
        mj, mn, bd = (int(x) for x in a.client_version.split('.'))
        fp, urls = ask_server(out, mj, mn, bd)
        if not fp:
            sys.exit('\nThe game server did not give the current content hash.\n'
                     'Download the latest Hay Day .apk or .xapk (for example from APKMirror or APKPure) and run:\n'
                     '  py hayday_fetch.py --apk "path\\to\\the\\file.xapk"\n'
                     'You can also send server_answer.bin from ' + out + ' to Claude to look at.')
    sha = fp['sha']; files = fp['files']
    json.dump(fp, open(os.path.join(out, 'fingerprint.json'), 'w', encoding='utf-8'), indent=1)
    log(f'version {fp.get("version", "?")}, content hash {sha}, {len(files)} files listed')

    want = [f for f in files if a.all or f['file'].lower().endswith('.csv')]
    log(f'reading {len(want)} {"files" if a.all else "CSV files"}' + (' from the APK, the rest from the content server…' if apk else ' from the content server…'))
    ok = bad = 0; mismatch = []; from_apk = 0; cdn_fail = 0
    zpath = os.path.join(out, f'hayday_csv_{sha[:8]}.zip')
    with zipfile.ZipFile(zpath, 'w', zipfile.ZIP_DEFLATED) as zout:
        for i, f in enumerate(want, 1):
            name = f['file']
            raw_p = os.path.join(out, 'raw', *name.split('/'))
            try:
                data = apk.get(name) if apk else None
                if data is not None:
                    from_apk += 1
                elif os.path.exists(raw_p) and hashlib.sha1(open(raw_p, 'rb').read()).hexdigest() == f.get('sha'):
                    data = open(raw_p, 'rb').read()
                else:
                    if cdn_fail >= 5:
                        raise RuntimeError('skipped: the content server keeps refusing')
                    try:
                        data = http_get(f'{base}/{sha}/{name}')
                    except Exception:
                        data = None
                        for alt in ('https://game-assets.haydaygame.com',):
                            try: data = http_get(f'{alt}/{sha}/{name}'); base = alt; break
                            except Exception: pass
                        if data is None:
                            cdn_fail += 1; raise
                    cdn_fail = 0
                os.makedirs(os.path.dirname(raw_p), exist_ok=True); open(raw_p, 'wb').write(data)
                if f.get('sha') and hashlib.sha1(data).hexdigest() != f['sha']:
                    mismatch.append(name)
                if name.lower().endswith('.csv'):
                    txt = decode(data)
                    csv_p = os.path.join(out, 'csv', *name.split('/'))
                    os.makedirs(os.path.dirname(csv_p), exist_ok=True); open(csv_p, 'wb').write(txt)
                    zout.writestr(name, txt)
                ok += 1
            except Exception as e:
                bad += 1; log(f'  ! {name}: {e}')
            if i % 25 == 0 or i == len(want):
                log(f'  {i}/{len(want)}')
        zout.writestr('fingerprint.json', json.dumps(fp, indent=1))
        # sounds of the game, for the countdown bell of the calculator: database/audio/...
        if apk and apk.audio:
            sounds = []
            for name, (z, n) in sorted(apk.audio.items()):
                data = z.read(n); rel = 'audio/' + name
                p_ = os.path.join(out, 'csv', *rel.split('/')); os.makedirs(os.path.dirname(p_), exist_ok=True); open(p_, 'wb').write(data)
                zout.writestr(rel, data)
                if name.lower().endswith(AUDIO_EXT): sounds.append({'file': rel, 'bytes': len(data)})
            idx = json.dumps({'sounds': sounds}, indent=1)
            open(os.path.join(out, 'csv', 'audio', 'sounds.json'), 'w', encoding='utf-8').write(idx)
            zout.writestr('audio/sounds.json', idx)
            log(f'sounds: {len(sounds)} playable files, {len(apk.audio) - len(sounds)} FMOD banks, in audio/')
        elif apk:
            log('no sound files found inside the APK')
    log(f'\ndone: {ok} files ({from_apk} from the APK), {bad} failed' + (f', {len(mismatch)} with a different checksum than listed' if mismatch else ''))
    log('decoded CSV files:', os.path.join(out, 'csv'))
    log('zip of all decoded files:', zpath)
    log('unzip its content into the database folder of Hay Day Production Calculator')


if __name__ == '__main__':
    main()
