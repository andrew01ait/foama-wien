import base64
import gzip
import hashlib
import json
import sys
import tempfile
import unittest
import zipfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'scripts'))
from prepare_watch_timetable import prepare


class WatchTimetableTests(unittest.TestCase):
    def fixture(self, root):
        source = root / 'pwa/data/timetables/wien'
        source.mkdir(parents=True)
        manifest = dict(format=1, city='wien', timezone='Europe/Vienna', version='a' * 20,
                        validFrom='2026-11-09', validThrough='2026-12-12', sourceSha256='b' * 64,
                        stations={'wl:60201917': 0}, services=[['2026-11-12']], shards={})
        for i in range(32):
            data = {'wl:60201917': [['29B', 'Floridsdorf S U', 'bus', 'at:49:1917', '0', 0, [43200]]]} if i == 0 else {}
            raw = json.dumps(dict(format=1, version=manifest['version'], encoding='gzip-base64',
                                 payload=base64.b64encode(gzip.compress(json.dumps(data).encode(), mtime=0)).decode())).encode()
            (source / f'{i}.json').write_bytes(raw)
            manifest['shards'][str(i)] = hashlib.sha256(raw).hexdigest()[:16]
        (source / 'manifest.json').write_text(json.dumps(manifest))
        return source

    def test_complete_deterministic_pack_preserves_hard_dates_and_public_provenance(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            source = self.fixture(root)
            first = prepare(root)
            second = prepare(root)
            self.assertEqual(first, second)
            raw = (source / first['filename']).read_bytes()
            self.assertEqual(first['sha256'], hashlib.sha256(raw).hexdigest())
            self.assertEqual(first['bytes'], len(raw))
            self.assertEqual(raw, (root / 'wear/app/src/main/assets/timetable-wien.zip').read_bytes())
            with zipfile.ZipFile(source / first['filename']) as archive:
                self.assertEqual(33, len(archive.namelist()))
                self.assertEqual(json.loads(archive.read('manifest.json'))['validThrough'], '2026-12-12')
            self.assertEqual('2026-11-09', first['validFrom'])

    def test_separate_wear_import_does_not_replace_pwa_timetable(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            public = self.fixture(root)
            override = root / 'data/wear-timetable/wien'
            override.mkdir(parents=True)
            for file in public.iterdir():
                (override / file.name).write_bytes(file.read_bytes())
            source = override / 'manifest.json'
            manifest = json.loads(source.read_text())
            manifest.update(validFrom='2026-12-13', validThrough='2027-03-12')
            source.write_text(json.dumps(manifest))
            data = prepare(root)
            self.assertEqual('2027-03-12', data['validThrough'])
            self.assertEqual('2026-12-12', json.loads((public / 'manifest.json').read_text())['validThrough'])
            self.assertEqual(data, json.loads((public / 'watch.json').read_text()))
            self.assertTrue((public / data['filename']).is_file())
            self.assertFalse((override / data['filename']).exists())

    def test_published_wear_source_has_city_departures_each_day_and_fits_the_installed_app(self):
        root = Path(__file__).resolve().parents[1]
        source = root / 'data/wear-timetable/wien'
        if not source.exists():
            self.skipTest('No independent Wear source')
        import datetime as dt
        from collections import Counter, defaultdict
        from shutil import copytree
        with tempfile.TemporaryDirectory() as temp:
            isolated = Path(temp)
            copytree(source, isolated / 'data/wear-timetable/wien')
            public = isolated / 'pwa/data/timetables/wien'
            public.mkdir(parents=True)
            data = prepare(isolated)
            self.assertLess(data['bytes'], 4 * 1024 * 1024)
            self.assertGreaterEqual(data['stations'], 1500)
            counts = defaultdict(Counter)
            with zipfile.ZipFile(public / data['filename']) as archive:
                manifest = json.loads(archive.read('manifest.json'))
                self.assertEqual(len(archive.namelist()), 33)
                for key in manifest['shards']:
                    packed = archive.read(key + '.json')
                    self.assertLess(len(packed), 768 * 1024)
                    unpacked = gzip.decompress(base64.b64decode(json.loads(packed)['payload']))
                    self.assertLess(len(unpacked), 2 * 1024 * 1024)
                    for groups in json.loads(unpacked).values():
                        for _, _, mode, _, _, service, departures in groups:
                            for day in manifest['services'][service]:
                                counts[day][mode] += len(departures)
            day = dt.date.fromisoformat(data['validFrom'])
            while day <= dt.date.fromisoformat(data['validThrough']):
                for mode in ('metro', 'tram', 'bus'):
                    self.assertGreater(counts[day.isoformat()][mode], 1000, (day, mode))
                day += dt.timedelta(days=1)

    def test_bad_shard_cannot_be_packaged(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            source = self.fixture(root)
            (source / '4.json').write_text('{}')
            with self.assertRaises(ValueError):
                prepare(root)

    def test_manifest_and_station_shard_binding_is_enforced(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            source = self.fixture(root)
            path = source / 'manifest.json'
            manifest = json.loads(path.read_text())
            manifest['stations']['wl:60201917'] = 1
            path.write_text(json.dumps(manifest))
            with self.assertRaises(ValueError):
                prepare(root)


if __name__ == '__main__':
    unittest.main()
