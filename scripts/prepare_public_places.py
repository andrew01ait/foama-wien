#!/usr/bin/env python3
"""Build the small public WC and drinking-water catalogue from open city data."""

import argparse
import csv
from datetime import date
import io
import json
import re
from pathlib import Path
from urllib.parse import urlencode
from urllib.request import urlopen


ROOT = Path(__file__).resolve().parents[1]
GRAZ = 'https://geodaten.graz.at/'
ARS = 'https://hackathon.ars.electronica.art/datasets/'


def wfs(url, layer):
    return url + '?' + urlencode(dict(service='WFS', version='2.0.0', request='GetFeature',
                                      typeNames=layer, srsName='EPSG:4326', outputFormat='application/json'))


SOURCES = [
    ('wien', 'wc', 'wien-data-wfs', wfs('https://data.wien.gv.at/daten/geo', 'ogdwien:WCANLAGE2OGD'),
     'Stadt Wien · MA 48', 'https://www.wien.gv.at/zusammenleben/oeffentliche-wc', None),
    ('wien', 'water', 'wien-water', wfs('https://data.wien.gv.at/daten/geo', 'ogdwien:TRINKBRUNNENOGD'),
     'Stadt Wien · Wiener Wasser', 'https://www.wien.gv.at/umwelt/trinkbrunnen',
     'Viele Wiener Trinkbrunnen sind im Winter außer Betrieb.'),
    ('graz', 'wc', 'graz-csv', GRAZ+'webshare/OGD/Kategorien/Bevoelkerung_Gesellschaft/CSV/Oeffentliche_WC_Anlagen_Graz.csv',
     'Stadt Graz', 'https://data.europa.eu/data/datasets/oeffentliche-wc-anlagen-graz?locale=de', None),
    ('graz', 'water', 'graz-water', GRAZ+'arcgis/rest/services/OGD/OGD_WFS/MapServer/19/query?'+urlencode(
        dict(where='1=1', outFields='*', outSR='4326', f='geojson')),
     'Stadt Graz', 'https://data.europa.eu/data/datasets/stadt-graz_ffentliche-brunnen?locale=de',
     'Der Betrieb kann saisonal eingeschränkt sein.'),
    ('linz', 'wc', 'linz-wgs', ARS+'wc-anlagen/WC-Anlagen.csv',
     'Stadt Linz · Datenstand 2023', 'https://www.data.gv.at/katalog/datasets/461b3bd7-346d-4401-91d6-8009538c54a1', None),
    ('linz', 'water', 'linz-water', ARS+'trinkbrunnen/Trinkbrunnen.csv',
     'Stadt Linz · Datenstand 2023', 'https://www.data.gv.at/katalog/datasets/ee7668cf-46bc-4246-a6fa-4adfdb52a513',
     'Der Betrieb kann saisonal eingeschränkt sein.'),
    ('salzburg', 'wc', 'salzburg-wc', wfs('https://data.stadt-salzburg.at/geodaten/wfs', 'ogdsbg:wcanlage'),
     'Stadt Salzburg', 'https://www.stadt-salzburg.at/wc-anlagen/', None),
    ('salzburg', 'water', 'salzburg-water', wfs('https://data.stadt-salzburg.at/geodaten/wfs', 'ogdsbg:trinkwasserbrunnen'),
     'Stadt Salzburg', 'https://www.stadt-salzburg.at/index.php?id=63552', None),
]


def clean(value, length=280):
    return ' '.join(str(value or '').split())[:length]


def number(value):
    return float(str(value).replace(',', '.'))


def lat_lon_rows(payload, source):
    if source in ('graz-csv', 'linz-wgs', 'linz-water'):
        graz_csv = source == 'graz-csv'
        rows = csv.DictReader(io.StringIO(payload.decode('utf-8-sig')), delimiter=';' if graz_csv else ',')
        lat_key, lon_key = ('PHI', 'LAM') if graz_csv else ('lat', 'lon')
        for row in rows:
            if not row.get(lat_key) or not row.get(lon_key):
                continue
            yield row, number(row[lat_key]), number(row[lon_key])
        return

    data = json.loads(payload)
    if data.get('type') != 'FeatureCollection' or data.get('exceededTransferLimit'):
        raise ValueError(f'Invalid feature collection for {source}')
    features = data['features']
    if isinstance(data.get('numberMatched'), int) and data['numberMatched'] != len(features):
        raise ValueError(f'Incomplete feature collection for {source}')
    for feature in features:
        geometry = feature.get('geometry')
        if geometry and geometry['type'] == 'Point':
            lon, lat = geometry['coordinates'][:2]
            yield feature['properties'], lat, lon


def parse_details(source, row):
    if source == 'wien-data-wfs':
        category = clean(row['KATEGORIE']).casefold()
        if clean(row['AKTIV_TXT']).casefold() != 'ja' or re.fullmatch(r'pisso(?:ir|ior)\b', category):
            return None
        restrictions = clean(row['EINSCHRAENKUNGEN'])
        return dict(key=row['WC_ID'] or row['OBJECTID'], name=row['STRASSE'] or row['ORTSANGABE'],
                    address=row['ORTSANGABE'], hours=row['OEFFNUNGSZEIT'],
                    note='' if 'ohne einschränkungen' in restrictions.casefold() else restrictions,
                    accessible=row['ICON'] == 'B' or 'barrierefrei' in category,
                    eurokey='eurokey' in clean(row['AUSSTATTUNG']).casefold())
    if source == 'wien-water':
        kind = clean(row['BASIS_TYP_TXT'])
        if kind not in {'Trinkbrunnen', 'Trinkbrunnen mit Tränke', 'Trinkhydrant', 'Trinkhydrant mit Tränke',
                        'Mobiler Trinkbrunnen mit Sprühnebelfunktion'}:
            return None
        return dict(key=row['OBJECTID'], name=kind, note='Saisonaler Betrieb' if kind.startswith('Mobiler') else '')
    if source == 'graz-csv':
        return dict(key=row['OBJECTID'], name=row['NAME'], address=row['ANSCHRIFT'])
    if source == 'graz-water':
        if row['BRUNNENART'] != 'Trinkbrunnen':
            return None
        return dict(key=row['OBJEKT_ID'], name=' '.join(filter(None, (row['STRASSENNAME'], row['HAUS_NR']))))
    if source == 'linz-wgs':
        if row['art'] == 'Mobile WC Kabinen':
            return None
        winter = row['wintersperre']
        note = 'Wintersperre: '+winter if winter and winter != 'nein' else ''
        return dict(key=row['id'], name=row['name'], hours=row['oeffnungszeiten'], note=note,
                    accessible=row['barrierefrei']=='true', eurokey=row['eurokey']=='true')
    if source == 'linz-water':
        if row['trinkwasser'] != 'true' or row['in_betrieb'] != 'true':
            return None
        hours = row['betriebszeit']
        return dict(key=row['id'], name=row['aufstellungsort'], hours='' if hours == 'keine Angabe' else hours)
    if source == 'salzburg-wc':
        fee = clean(row['GEBUEHR'])
        features = ['Nette Toilette' if row['TYP'] == 'Nette Toilette' else '',
                    'Gebührenpflichtig' if fee.startswith('gebührenpflichtig') else fee.capitalize(), clean(row['BEMERKUNG'])]
        return dict(key=row['ID'], name=row['NAME'], address=row['ADRESSE'], hours=row['OEFFNUNGSZEITEN'],
                    note=' · '.join(filter(None, features)), accessible=row['BARRIEREFREI']=='Ja', eurokey=row['EUROKEY']=='Ja')
    return dict(key=row['ID'], name=re.sub(r'^\d+[A-Z]?\s+TWB\s+', '', clean(row['NAME'])), note=clean(row['BETRIEB']).capitalize())


def build(input_dir=None):
    sources, places = [], []
    for city, kind, file, url, label, info, notice in SOURCES:
        if input_dir is None:
            with urlopen(url, timeout=30) as response:
                payload = response.read(2_000_001)
            if len(payload) > 2_000_000:
                raise ValueError(f'Source too large: {file}')
        else:
            payload = (input_dir / ('wc-'+file)).read_bytes()
        source_id = len(sources)
        license_id = 'CC BY 3.0 AT' if city == 'salzburg' else 'CC BY 4.0'
        sources.append(dict(city=city, kind=kind, label=label, url=info, license=license_id,
                            **({'notice': notice} if notice else {})))
        ids = set()
        for row, lat, lon in lat_lon_rows(payload, file):
            if not 46 <= lat <= 50 or not 9 <= lon <= 18:
                raise ValueError(f'Coordinate outside Austria: {file}')
            fields = parse_details(file, row)
            if fields is None:
                continue
            identifier = f"{city}-{kind}-{fields.pop('key')}"
            if identifier in ids:
                raise ValueError(f'Duplicate identifier: {identifier}')
            ids.add(identifier)
            fields = {k: clean(value) if isinstance(value, str) else value for k, value in fields.items() if value}
            if fields.get('name') == fields.get('address'):
                fields.pop('address', None)
            places.append(dict(id=identifier, kind=kind, source=source_id,
                               lat=round(lat, 6), lon=round(lon, 6), **fields))
        if not ids:
            raise ValueError(f'No usable locations: {file}')
        print(f'{city} {kind}: {len(ids)}')
    return dict(format=1, snapshot=date.today().isoformat(), sources=sources, places=sorted(places, key=lambda place: place['id']))


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--input-dir', type=Path, help='Use previously downloaded source files from this directory')
    options = parser.parse_args()
    data = build(options.input_dir)
    (ROOT / 'pwa/data/public-places.json').write_text(json.dumps(data, ensure_ascii=False, separators=(',', ':'))+'\n', encoding='utf-8')
