#!/usr/bin/env python3
"""Build the Foama station boards from public GTFS timetables."""

import argparse
import csv
from collections import defaultdict
from datetime import date, datetime, timedelta
import gzip
import io
import json
import re
import subprocess
from pathlib import Path
from zoneinfo import ZoneInfo
from zipfile import ZipFile, ZipInfo

ROOT = Path(__file__).resolve().parents[1] / 'pwa' / 'data'
BOARDS = ROOT / 'intercity'
RAIL_SOURCE = 'Mobilitätsverbünde Österreich · ÖBB und weitere Bahnen'
FLIX_SOURCE = 'FlixBus France'
BLA_SOURCE = 'BlaBlaCar Bus · COMUTO'
INNSBRUCK_SOURCE = 'Verkehrsverbund Tirol · IVB und weitere Betreiber'
CITY_CENTERS = {
    'wien': (48.209, 16.420, .126, .243),
    'graz': (47.070, 15.438, .077, .084),
    'linz': (48.289, 14.297, .074, .099),
    'salzburg': (47.799, 13.047, .052, .083),
    'innsbruck': (47.267, 11.394, .034, .136),
}
CITY_NAMES = {
    'wien': ('Wien ', 'Vienna '),
    'graz': ('Graz ', 'Graz ('),
    'linz': ('Linz ', 'Linz/Donau '),
    'salzburg': ('Salzburg ',),
    'innsbruck': ('Innsbruck ',),
}
EVA = {
    'Wien Hauptbahnhof': '8103000',
    'Wien Siemensstraße': '8100796',
    'Innsbruck Hauptbahnhof': '8100108',
    'Linz/Donau Hauptbahnhof': '8100013',
    'Salzburg Hauptbahnhof': '8100002',
    'Graz Hauptbahnhof': '8100173',
    'Wien Westbahnhof': '8100003',
    'Wien Meidling': '8100514',
    'Wien Floridsdorf': '8100236',
    'Wien Praterstern': '8100349',
    'Wien Hütteldorf': '8100447',
    'Wien Mitte-Landstraße': '8100449',
}
# Station selector at https://infotogo.oebb.at/. These IDs differ from the Trainboard EVA IDs.
INFO_TO_GO = {
    'Graz Don Bosco Bahnhof': '8103488',
    'Graz Hauptbahnhof': '8103172',
    'Graz Liebenau Murpark': '8105285',
    'Graz Puntigam Bahnhof': '8103175',
    'Innsbruck Allerheiligenhöfe Bahnhof': '8102222',
    'Innsbruck Hauptbahnhof': '8101187',
    'Innsbruck Hötting Bahnhof': '8102221',
    'Innsbruck Messe Bahnhof': '8101344',
    'Innsbruck Westbahnhof': '8101189',
    'Linz Hauptbahnhof': '8101073',
    'Linz/Donau Ebelsberg Bahnhof': '8101067',
    'Linz/Donau Oed Bahnhst': '8101591',
    'Linz/Donau Pichling Bahnhst': '8101066',
    'Linz/Donau Urfahr Bahnhof': '8101661',
    'Linz/Donau Wegscheid Bahnhof': '8101600',
    'Salzburg Aigen S-Bahn': '8101121',
    'Salzburg Aiglhof S-Bahn': '8101005',
    'Salzburg Gnigl S-Bahn': '8105737',
    'Salzburg Hauptbahnhof': '8101114',
    'Salzburg Kasern S-Bahn': '8101113',
    'Salzburg Liefering S-Bahn': '8101116',
    'Salzburg Mülln-Altstadt S-Bahn': '8101004',
    'Salzburg Parsch S-Bahn': '8101120',
    'Salzburg Sam S-Bahn': '8101118',
    'Salzburg Taxham Europark S-Bahn': '8101171',
    'Wien Aspern Nord': '8101292',
    'Wien Atzgersdorf': '8103109',
    'Wien Blumental': '8103191',
    'Wien Breitensee': '8101250',
    'Wien Brünner Straße': '8101248',
    'Wien Erzherzog-Karl-Straße': '8102890',
    'Wien Floridsdorf': '8102806',
    'Wien Grillgasse': '8102961',
    'Wien Hadersdorf': '8101009',
    'Wien Haidestraße': '8102854',
    'Wien Hauptbahnhof': '8101003',
    'Wien Heiligenstadt': '8102406',
    'Wien Hetzendorf': '8103108',
    'Wien Hirschstetten': '8102891',
    'Wien Hütteldorf': '8101008',
    'Wien Matzleinsdorfer Platz': '8102848',
    'Wien Meidling': '8103107',
    'Wien Mitte-Landstraße': '8102842',
    'Wien Oberdöbling': '8101255',
    'Wien Penzing': '8101006',
    'Wien Praterkai': '8102858',
    'Wien Praterstern': '8102801',
    'Wien Siemensstraße': '8102807',
    'Wien Simmering': '8102855',
    'Wien Spittelau': '8102404',
    'Wien St. Marx': '8103032',
    'Wien Stadlau': '8105200',
    'Wien Strebersdorf': '8102646',
    'Wien Süßenbrunn': '8102810',
    'Wien Traisengasse': '8102803',
    'Wien Weidlingau Bahnhof': '8101010',
    'Wien Westbahnhof': '8101001',
    'Wien Wolf in der Au': '8101007',
}
# Station pages from the official directory for stops outside the InfoToGo selector.
OEBB_STATION_PATHS = {
    'Linz/Donau Franckstraße Bahnhof': '/bahnhof/oberoesterreich/franckstrasse',
    'Wien Franz-Josefs-Bahnhof': '/bahnhof/wien/wien-franz-josefs-bahnhof',
    'Wien Geiselbergstraße': '/bahnhof/wien/geiselbergstrasse',
    'Wien Gersthof': '/bahnhof/wien/gersthof',
    'Wien Handelskai': '/bahnhof/wien/handelskai',
    'Wien Hernals': '/bahnhof/wien/hernals',
    'Wien Jedlersdorf': '/bahnhof/wien/jedlersdorf',
    'Wien Kaiserebersdorf': '/bahnhof/wien/kaiserebersdorf',
    'Wien Krottenbachstraße': '/bahnhof/wien/krottenbachstrasse',
    'Wien Leopoldau': '/bahnhof/wien/leopoldau',
    'Wien Liesing': '/bahnhof/wien/liesing',
    'Wien Nußdorf': '/bahnhof/wien/nussdorf',
    'Wien Ottakring': '/bahnhof/wien/ottakring',
    'Wien Rennweg': '/bahnhof/wien/rennweg',
    'Wien Zentralfriedhof': '/bahnhof/wien/zentralfriedhof',
}
DISPLAY_NAMES = {
    'Linz/Donau Hauptbahnhof': 'Linz Hauptbahnhof',
    'Vienna Central Station': 'Wien Hauptbahnhof',
    'Vienna Erdberg (Busterminal VIB)': 'Wien Erdberg (VIB)',
    'Vienna West Station (Felberstraße)': 'Wien Westbahnhof (Felberstraße)',
    'Vienna Matzleinsdorferplatz (Triester Straße)': 'Wien Matzleinsdorfer Platz (Triester Straße)',
    'Vienna (Karlsplatz)': 'Wien Karlsplatz',
    'Vienna - Bus Station': 'Wien Erdberg (VIB) · BlaBlaCar Bus',
    'Salzburg P&R South': 'Salzburg P+R Süd · BlaBlaCar Bus',
    'Linz central train station (Wissensturm)': 'Linz Hauptbahnhof (Wissensturm)',
    'Salzburg South (Hellbrunner Landesstraße)': 'Salzburg Süd (Hellbrunner Landesstraße)',
}
DOWS = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday']

def rows(feed, table):
    filename = next((name for name in feed.namelist() if name.rsplit('/', 1)[-1] == table + '.txt'), None)
    if filename:
        with io.TextIOWrapper(feed.open(filename), encoding='utf-8-sig', newline='') as file:
            yield from csv.DictReader(file)

def compact(data):
    return json.dumps(data, ensure_ascii=False, separators=(',', ':'))

def identify_city(stop, allow_base_names=False):
    name = stop['stop_name'].strip()
    lat, lon = float(stop['stop_lat']), float(stop['stop_lon'])
    for city, (y, x, dy, dx) in CITY_CENTERS.items():
        matches = name.startswith(CITY_NAMES[city]) or allow_base_names and name in (prefix.strip() for prefix in CITY_NAMES[city])
        if abs(lat-y) <= dy and abs(lon-x) <= dx and matches:
            return city
    return None

def local_identity(stop_id):
    match = re.fullmatch(r'P?at:(\d+:\d+)(?::\d+:\d+)?', stop_id)
    return 'at:' + match[1] if match else None

def local_mode(gtfs_type):
    value = int(gtfs_type)
    if value == 0 or 900 <= value <= 906:
        return 'tram'
    if value in (3, 11) or 700 <= value < 800:
        return 'bus'
    return None

def load_calendar(feed, used, since, timezone):
    tz = ZoneInfo(timezone)
    service_days = defaultdict(set)
    for row in rows(feed, 'calendar'):
        service = row['service_id']
        if service not in used:
            continue
        start, end = date.fromisoformat(row['start_date']), date.fromisoformat(row['end_date'])
        # Retain the previous operating day for services after midnight.
        current = max(start, since - timedelta(days=1)) if since else start
        while current <= end:
            if row[DOWS[current.weekday()]] == '1':
                service_days[service].add(current)
            current += timedelta(days=1)
    for row in rows(feed, 'calendar_dates'):
        if row['service_id'] not in used:
            continue
        day = date.fromisoformat(row['date'])
        if since and day < since - timedelta(days=1):
            continue
        target = service_days[row['service_id']]
        if row['exception_type'] == '1':
            target.add(day)
        elif row['exception_type'] == '2':
            target.discard(day)
    active = sorted(set().union(*service_days.values())) if service_days else []
    times = [[day.strftime('%Y%m%d'), int(datetime(day.year, day.month, day.day, 12, tzinfo=tz).timestamp()) - 43200] for day in active]
    indexes = {day: index for index, day in enumerate(active)}
    # Pack a service's active dates into hex nibbles for small, constant-time lookups.
    packed = {}
    for service, dates in service_days.items():
        if not dates:
            continue
        mask = [0] * (1 + max(indexes[day] for day in dates) // 4)
        for day in dates:
            i = indexes[day]
            mask[i // 4] |= 1 << (i % 4)
        packed[service] = ''.join(format(n, 'x') for n in mask)
    return times, packed

def seconds(value):
    if not value:
        return None
    hour, minute, second = map(int, value.split(':'))
    return 3600 * hour + 60 * minute + second

def source_routes(feed, kind, blablacar=False):
    routes = {}
    for row in rows(feed, 'routes'):
        mode, route_type = None, int(row['route_type'])
        if kind == 'rail' and (route_type == 2 or 100 <= route_type < 200):
            mode = 'rail'
        elif kind == 'coach' and route_type in (3, 200) and (row['agency_id'] == 'FLIXBUS-eu' or blablacar):
            mode = 'coach'
        elif kind == 'urban':
            mode = local_mode(route_type)
        if mode:
            routes[row['route_id']] = (mode, row['route_short_name'].strip(), row['agency_id'])
    return routes

def label(name, trip, mode, blablacar=False):
    if mode == 'rail':
        return trip.get('trip_short_name', '').strip() or name or 'Zug'
    if mode == 'coach':
        if blablacar:
            return trip.get('trip_short_name', '').strip() or 'BlaBlaCar Bus'
        return name.removeprefix('FlixBus ').strip() or 'FlixBus'
    return name

def extract(input_path, kind, name, since, stations, urban_catalog, tracks):
    written = set()
    blablacar = kind == 'coach' and name == 'blablacar'
    with ZipFile(input_path) as feed:
        agency = {row['agency_id']: row for row in rows(feed, 'agency')}
        timezone = next(iter(agency.values()))['agency_timezone']
        all_stops = {row['stop_id']: row for row in rows(feed, 'stops')}
        chosen = {}
        for stop_id, row in all_stops.items():
            if not row.get('stop_lat') or not row.get('stop_lon'):
                continue
            parent_id = row.get('parent_station', '')
            parent = all_stops.get(parent_id, row)
            station_name = parent['stop_name'].strip()
            if kind == 'urban':
                city = 'innsbruck'
                lat, lon = float(row['stop_lat']), float(row['stop_lon'])
                identity = local_identity(stop_id)
                if not identity or abs(lat-47.269) > .084 or abs(lon-11.400) > .135:
                    continue
            else:
                city = identify_city(parent, blablacar)
                if not city or kind == 'coach' and row.get('location_type', '') not in ('', '0'):
                    continue
                identity = stop_id if kind == 'coach' else local_identity(parent_id or stop_id)
                if not identity:
                    continue
                if blablacar:
                    identity = 'blablacar:' + identity
            station_id = ('innsbruck' if kind == 'urban' else kind) + ':' + identity
            chosen[stop_id] = (station_id, city, parent, station_name)

        routes = source_routes(feed, kind, blablacar)
        trips = {row['trip_id']: row for row in rows(feed, 'trips') if row['route_id'] in routes}
        board_events = defaultdict(list)
        termini = {}
        for row in rows(feed, 'stop_times'):
            trip_id, stop_id = row['trip_id'], row['stop_id']
            if trip_id not in trips or stop_id not in all_stops:
                continue
            sequence = int(row['stop_sequence'])
            if sequence > termini.get(trip_id, (-1, ''))[0]:
                termini[trip_id] = sequence, stop_id
            if stop_id in chosen and row.get('pickup_type') != '1' and row['departure_time']:
                board_events[trip_id].append(row)
        days, calendar = load_calendar(feed, {trips[trip]['service_id'] for trip in board_events}, since, timezone)
        calls_by_trip = defaultdict(list)
        if kind in ('rail', 'coach'):
            for row in rows(feed, 'stop_times'):
                trip_id, stop_id = row['trip_id'], row['stop_id']
                if trip_id not in board_events or trips[trip_id]['service_id'] not in calendar:
                    continue
                if stop_id not in all_stops or row.get('drop_off_type') == '1':
                    continue
                stop = all_stops[stop_id]
                parent = all_stops.get(stop.get('parent_station', ''), stop)
                stop_name = parent['stop_name'].strip()
                calls_by_trip[trip_id].append((int(row['stop_sequence']), DISPLAY_NAMES.get(stop_name, stop_name)))
        output = defaultdict(list)
        for trip_id, events in board_events.items():
            trip = trips[trip_id]
            service = trip['service_id']
            if service not in calendar:
                continue
            mode, route, agency_id = routes[trip['route_id']]
            line = label(route, trip, mode, blablacar)
            last_sequence, last_stop = termini[trip_id]
            calls = sorted(calls_by_trip.get(trip_id, ()))
            headsign = trip['trip_headsign'].strip() or all_stops[last_stop]['stop_name'].strip()
            if blablacar:
                headsign = all_stops[last_stop]['stop_name'].strip()
            for row in events:
                sequence = int(row['stop_sequence'])
                if sequence >= last_sequence:
                    continue
                stop_id = row['stop_id']
                station_id, city, stop, station_name = chosen[stop_id]
                platform = all_stops[stop_id].get('platform_code', '').strip() or tracks.get(stop_id, '')
                destination = row.get('stop_headsign', '').strip() or headsign
                next_stops = tuple(dict.fromkeys(stop_name for index, stop_name in calls if index > sequence))
                event = (service, seconds(row['departure_time']), line, destination, platform,
                                           trip_id if kind == 'coach' else '', stop_id if kind == 'coach' else '', sequence if kind == 'coach' else 0,
                         mode, agency[agency_id]['agency_name'])
                output[station_id].append(event if kind == 'urban' else (*event, next_stops, route))
                if kind == 'urban':
                    identity = local_identity(stop_id)
                    item = urban_catalog.setdefault(station_id, {
                        'id': station_id, 'name': station_name, 'city': city,
                        'lat': float(stop['stop_lat']), 'lon': float(stop['stop_lon']),
                        'provider': 'transitous', 'ifopt': identity, 'providerStopId': '',
                        'providerStopIds': set(), 'modes': set(), 'lines': set(),
                    })
                    provider_id = f'at-Fahrplandaten-Verkehrsverbund-Tirol-Flex-{name}_{stop_id}'
                    item['providerStopIds'].add(provider_id)
                    item['modes'].add(mode)
                    if line:
                        item['lines'].add((line, mode))
                else:
                    display_name = DISPLAY_NAMES.get(station_name, station_name)
                    stations[station_id] = {
                        'id': station_id, 'city': city, 'kind': kind,
                        'name': display_name,
                        'lat': float(stop['stop_lat']), 'lon': float(stop['stop_lon']),
                        'providerId': stop_id if kind == 'coach' else EVA.get(station_name),
                    }
                    if kind == 'rail':
                        if display_name in INFO_TO_GO:
                            stations[station_id]['infoToGoId'] = INFO_TO_GO[display_name]
                        elif display_name in OEBB_STATION_PATHS:
                            stations[station_id]['oebbStationPath'] = OEBB_STATION_PATHS[display_name]
                    if blablacar:
                        stations[station_id].update(source='blablacar', scheduleSource=BLA_SOURCE)
                        if station_name in ('Graz', 'Innsbruck'):
                            stations[station_id]['name'] = station_name + ' · BlaBlaCar Bus'
        by_city = defaultdict(dict)
        for station_id, events in output.items():
            city = 'innsbruck' if kind == 'urban' else stations[station_id]['city']
            shard = int(station_id.rsplit(':', 1)[1]) % 32 if kind == 'urban' else None
            by_city[(city, shard)][station_id] = sorted(set(events))
        for (city, shard), boards in sorted(by_city.items()):
            file = f'{kind}-{city}-{name}' if shard is None else f'{kind}-{city}-{name}-{shard}'
            used = {event[0] for events in boards.values() for event in events}
            paths = sorted({event[10] for events in boards.values() for event in events if len(event) > 10})
            path_index = {path: index for index, path in enumerate(paths)}
            words = {event[i] for events in boards.values() for event in events for i in (2, 3, 4, 5, 6, 8, 9)}
            words.update(event[11] for events in boards.values() for event in events if len(event) > 11)
            strings = sorted(words.union(name for path in paths for name in path))
            string_index = {value: index for index, value in enumerate(strings)}
            data = {'days': days, 'calendar': {key: calendar[key] for key in sorted(used)}, 'strings': strings,
                    'stations': {key: [[value if i in (0, 1, 7) else path_index[value] if i == 10 else string_index[value]
                                        for i, value in enumerate(event)] for event in events] for key, events in sorted(boards.items())}}
            if paths:
                data['paths'] = [[string_index[value] for value in path] for path in paths]
            dest = BOARDS / (file + '.json.gz')
            written.add(dest)
            dest.write_bytes(gzip.compress(compact(data).encode(), mtime=0))
            print(file, len(boards), sum(map(len, boards.values())), days[-1][0], dest.stat().st_size)
    return written

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--rail', action='append', nargs=2, metavar=('FEED_NAME', 'GTFS_ZIP'), required=True)
    parser.add_argument('--innsbruck', action='append', nargs=2, metavar=('FEED_YEAR', 'GTFS_ZIP'), required=True)
    parser.add_argument('--oebb', action='append', nargs=2, default=[], metavar=('FEED_NAME', 'GTFS_ZIP'),
                        help='Add platform labels directly from the matching year of the ÖBB operator feed')
    parser.add_argument('--flixbus', type=Path, required=True)
    parser.add_argument('--blablacar', type=Path, help='Optional public BlaBlaCar Bus operator GTFS ZIP')
    parser.add_argument('--since', type=date.fromisoformat, help='Earliest published date, in YYYY-MM-DD')
    args = parser.parse_args()

    BOARDS.mkdir(exist_ok=True)
    previous = set(BOARDS.glob('*.json.gz'))
    written = set()
    stations, urban_catalog = {}, {}
    direct_tracks = {}
    for name, archive in args.oebb:
        with ZipFile(archive) as feed:
            direct_tracks[name] = {row['stop_id']: row['platform_code'].strip()
                                   for row in rows(feed, 'stops') if row.get('platform_code')}
    coach_feeds = [('flixbus', args.flixbus)]
    if args.blablacar:
        coach_feeds.append(('blablacar', args.blablacar))
    for kind, feeds in [('rail', args.rail), ('coach', coach_feeds), ('urban', args.innsbruck)]:
        for name, path in feeds:
            if not re.fullmatch(r'[a-z0-9-]+', name):
                parser.error('Feed names may contain lowercase ASCII letters, numbers and hyphens')
            tracks = direct_tracks.get(name, {}) if kind == 'rail' else {}
            written.update(extract(path, kind, name, args.since, stations, urban_catalog, tracks))
    for obsolete in previous - written:
        obsolete.unlink()
    with ZipFile(ROOT / 'flixbus-timetable.zip', 'w') as archive:
        archive.writestr(ZipInfo('LICENSE.txt'), 'Data source: FlixBus France. Foama stop and departure extract (modified).\n'
                         'Open Database License 1.0: https://opendatacommons.org/licenses/odbl/1-0/\n'
                         'Original: https://transport.data.gouv.fr/datasets/flixbus-horaires-theoriques-du-reseau-europeen-1\n')
        archive.writestr(ZipInfo('stations.json'), compact({
            'stations': [station for station in stations.values() if station['kind'] == 'coach' and station.get('source') != 'blablacar'],
        }))
        for path in sorted(written):
            if path.name.startswith('coach-') and path.name.endswith('-flixbus.json.gz'):
                archive.writestr(ZipInfo(path.name), path.read_bytes())
    (BOARDS / 'stations.json').write_text(compact({
        'sources': {'rail': RAIL_SOURCE, 'coach': FLIX_SOURCE},
        'stations': sorted(stations.values(), key=lambda item: (item['city'], item['kind'], item['name'])),
    }) + '\n')
    subprocess.run(['node', str(Path(__file__).with_name('annotate_rail_services.mjs')), str(BOARDS)], check=True)
    for item in urban_catalog.values():
        for key in ('modes', 'providerStopIds'):
            item[key] = sorted(item[key])
        item['providerStopId'] = item['providerStopIds'][0]
        item['lines'] = [{'route': route, 'mode': mode} for route, mode in sorted(item['lines'])]
    (ROOT / 'cities' / 'innsbruck.json').write_text(compact({
        'format': 1, 'city': 'innsbruck', 'source': 'https://transitous.org/sources/',
        'attribution': INNSBRUCK_SOURCE,
        'stops': sorted(urban_catalog.values(), key=lambda item: item['name']),
    }) + '\n')

if __name__ == '__main__':
    main()
