package at.foama.wien;

import android.content.res.AssetManager;
import org.json.JSONArray;
import org.json.JSONObject;
import java.io.InputStream;
import java.io.IOException;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.*;
import java.util.zip.GZIPInputStream;

/** Published schedules work offline. Live overlays belong to the foreground session. */
final class RailBoards {
    private static final long LIVE_MAX_AGE = 180_000, WINDOW = 10_800_000;
    private static final ZoneId VIENNA = ZoneId.of("Europe/Vienna");
    private static final DateTimeFormatter DATE = DateTimeFormatter.BASIC_ISO_DATE;
    private final AssetManager assets;
    private final Map<String,Repo.Stop> railByUrban = new HashMap<>(), urbanByRail = new HashMap<>();
    private final Map<String,Snapshot> boards = new LinkedHashMap<>();
    private final Map<String,JSONArray> schedules = new LinkedHashMap<>(12, .75f, true);
    private final Map<String,Plan> planRows = new HashMap<>();

    RailBoards(AssetManager assets) { this.assets = assets; }
    static boolean isRail(Repo.Stop stop) { return stop != null && stop.provider.equals("rail-board"); }
    static boolean localTrain(String mode) { return mode.equals("sbahn") || mode.equals("regional"); }
    void link(Repo.Stop urban, Repo.Stop rail) {
        if (urban == null || rail == null || !urban.city.equals(rail.city)) return;
        railByUrban.put(urban.id, rail);
        urbanByRail.put(rail.id, urban);
    }
    Repo.Stop representative(Repo.Stop stop) { return urbanByRail.getOrDefault(stop.id, stop); }
    Repo.Stop railAt(Repo.Stop stop) { return stop == null || isRail(stop) ? stop : railByUrban.get(stop.id); }

    private synchronized JSONArray schedule(String id) {
        JSONArray known = schedules.get(id);
        if (known != null) return known;
        JSONArray result;
        try (InputStream in = new GZIPInputStream(assets.open("rail-boards/"+id.replace(':','_')+".json.gz"))) {
            result = new JSONArray(new String(Repo.readBytes(in), StandardCharsets.UTF_8));
        } catch (Exception unavailable) { result = new JSONArray(); }
        schedules.put(id, result);
        if (schedules.size() > 12) {
            String evicted = schedules.keySet().iterator().next();
            schedules.remove(evicted);planRows.remove(evicted);
        }
        return result;
    }

    private static final class Snapshot {
        final String validUntil;
        final List<Repo.Departure> rows;
        Snapshot(String validUntil, List<Repo.Departure> rows) { this.validUntil = validUntil; this.rows = rows; }
    }

    static final class Query {
        final Repo.Stop station;
        final List<String> lines, destinations, operators;
        final String towards;
        Query(Repo.Stop station, String route, String towards) {
            this(station,route.isEmpty()?Collections.emptyList():Collections.singletonList(route),
                Collections.emptyList(),Collections.emptyList(),towards);
        }
        Query(CommuterBoard.Entry entry) { this(entry.stop,entry.lines,entry.destinations,entry.operators,""); }
        private Query(Repo.Stop station, List<String> lines, List<String> destinations, List<String> operators, String towards) {
            this.station=station;this.lines=lines;this.destinations=destinations;this.operators=operators;this.towards=towards;
        }
        String key() {
            return station.id+"|"+new JSONArray(lines)+"|"+new JSONArray(destinations)+"|"+new JSONArray(operators)+"|"+towards;
        }
        String url(String base) throws IOException {
            StringBuilder url = new StringBuilder(base+"/api/intercity/board?station="+URLEncoder.encode(station.id,"UTF-8")+"&zugart=sbahn&zugart=regional");
            for (String line : lines) if (line.length()<=40) url.append("&linie=").append(URLEncoder.encode(line,"UTF-8"));
            for (String name : destinations) url.append("&ziel=").append(URLEncoder.encode(name,"UTF-8"));
            for (String name : operators) url.append("&betreiber=").append(URLEncoder.encode(name,"UTF-8"));
            if (!towards.isEmpty() && towards.length()<=100) url.append("&richtung=").append(URLEncoder.encode(towards,"UTF-8"));
            return url.toString();
        }
    }

    private final Map<String,Long> attempts = new LinkedHashMap<>();
    private long lastAttempt = -1;
    Query nextQuery(List<Query> visible, long elapsed, boolean saving) {
        if (lastAttempt >= 0 && elapsed - lastAttempt < (saving ? 120_000 : 60_000)) return null;
        Query next = visible.stream().min(Comparator.comparingLong(q -> attempts.getOrDefault(q.key(),-1L))).orElse(null);
        if (next != null) {
            lastAttempt = elapsed;
            attempts.remove(next.key());attempts.put(next.key(),elapsed);
            if (attempts.size()>96) attempts.remove(attempts.keySet().iterator().next());
        }
        return next;
    }

    void fetch(Query query, RequestScope scope) throws Exception {
        JSONObject result = new JSONObject(Repo.jsonHttp(query.url(BuildConfig.FOAMA_BASE_URL),"GET",null,scope));
        scope.commit(() -> accept(query,result));
    }

    synchronized void accept(Query query, JSONObject response) throws IOException {
        JSONArray items = response.optJSONArray("departures");
        if (!response.optString("station").equals(query.station.id) || items == null || items.length() > 16)
            throw new IOException("Ungültige Bahnabfahrten");
        List<Repo.Departure> rows = new ArrayList<>();
        for (int i=0;i<items.length();i++) {
            JSONObject row = items.optJSONObject(i);
            if (row == null) continue;
            String route = row.optString("route"), line = row.optString("lineName"), next = "";
            if (line.matches("(?i)^(S|R|REX|CJX)\\s*\\d{1,3}$")) route = line;
            String mode = row.optString("serviceClass");
            if (!localTrain(mode) && !mode.equals("long")) mode = modeFor(line,route,row.optString("scheduledRoute"));
            if (!localTrain(mode) || route.isEmpty() || route.length() > 40) continue;
            String towards = row.optString("towards");
            long scheduled = Repo.parseDate(row.optString("scheduled"));
            long real = Repo.parseDate(row.optString("realtime"));
            long fetched = Repo.parseDate(row.optString("fetchedAt"));
            if (scheduled <= 0 || towards.isEmpty() || towards.length() > 160) continue;
            JSONArray calls = row.optJSONArray("calls");
            if (calls != null) next = calls.optString(0);
            Repo.Departure departure = row(query.station.id,mode,route,towards,row.optString("platform"),next,scheduled,
                row.optString("scheduledRoute",row.optString("route")));
            departure.operator=row.optString("operator");
            departure.calls=Repo.strings(calls);
            departure.calls.addAll(Repo.strings(row.optJSONArray("via")));
            boolean cancelled = row.optBoolean("cancelled");
            if (fetched > 0 && (real > 0 || cancelled)) {
                departure.fetchedAt = fetched;
                departure.when = cancelled ? scheduled : real;
                departure.cancelled = cancelled;
                departure.quality = "Live";
                departure.offline = false;
            } else if (!row.optString("source").equals("gtfs")) continue;
            rows.add(departure);
        }
        Snapshot previous=boards.remove(query.key());
        if(previous!=null){
            long checked=response.optLong("checkedAt",System.currentTimeMillis());
            List<Repo.Departure> retained=new ArrayList<>();
            for(Repo.Departure prior:previous.rows){
                if(!fresh(prior,checked)||prior.when<checked)continue;
                Repo.Departure next=null;
                for(Repo.Departure candidate:rows){
                    if(!planKey(candidate).equals(planKey(prior)))continue;
                    if(next==null||next.offline)next=candidate;
                }
                if(next!=null?next.offline||next.fetchedAt<prior.fetchedAt:response.optBoolean("liveUnavailable"))
                    retained.add(prior);
            }
            rows.addAll(retained.subList(0,Math.min(16,retained.size())));
        }
        boards.put(query.key(), new Snapshot(response.optString("validUntil"),rows));
        if (boards.size() > 12) boards.remove(boards.keySet().iterator().next());
    }

    private static String modeFor(String... routes) {
        for (String route : routes) {
            if (route.matches("(?i)^S(?:\\s*\\d|\\s*-?Bahn).*")) return "sbahn";
            if (route.matches("(?i)^(?:R|REX|CJX|RE|RB)\\s*\\d.*")) return "regional";
        }
        return "";
    }

    private static Repo.Departure row(String station, String mode, String route, String towards, String track,
            String next, long time, String service) {
        Repo.Departure d = new Repo.Departure();
        d.stopKey = station; d.mode = mode; d.route = route; d.towards = towards;
        d.platform = track; d.nextStop = next; d.when = time; d.scheduled = time;
        d.trainService = service; d.offline = true;
        return d;
    }

    private static final class Plan {
        final long minute;
        final List<Repo.Departure> rows;
        Plan(long minute, List<Repo.Departure> rows) { this.minute = minute; this.rows = rows; }
    }

    private List<Repo.Departure> planned(Repo.Stop station, long now, String today) {
        long minute = now-now%60_000;
        JSONArray periods = schedule(station.id);
        Plan held = planRows.get(station.id);
        if (held != null && held.minute == minute) return held.rows;
        List<Repo.Departure> result = new ArrayList<>();
        boolean current = false;
        for (int i=0;i<periods.length();i++) {
            JSONArray days = periods.optJSONObject(i).optJSONArray("days");
            if (days.length() > 0 && days.optJSONArray(days.length()-1).optString(0).compareTo(today) >= 0) current = true;
        }
        if (!current) return result;
        for (int i=0;i<periods.length();i++) {
            JSONObject period = periods.optJSONObject(i);
            JSONArray days = period.optJSONArray("days"), rows = period.optJSONArray("rows");
            for (int day=0;day<days.length();day++) {
                JSONArray date = days.optJSONArray(day);
                long midnight = date.optLong(1)*1000L;
                if (midnight < now-3*86_400_000L || midnight > now+WINDOW) continue;
                for (int j=0;j<rows.length();j++) {
                    JSONArray trip = rows.optJSONArray(j);
                    long at = midnight+trip.optLong(1)*1000L;
                    if (at < minute-WINDOW || at > minute+WINDOW+60_000) continue;
                    String mask = trip.optString(0);
                    if (mask.length() <= day/4 || (Character.digit(mask.charAt(day/4),16)&(1<<(day%4))) == 0) continue;
                    List<String> calls = Repo.strings(trip.optJSONArray(5));
                    Repo.Departure departure = row(station.id,trip.optString(6),trip.optString(2),trip.optString(3),
                        trip.optString(4),calls.isEmpty()?"":calls.get(0),at,trip.optString(7));
                    departure.calls=calls;departure.operator=trip.optString(8);
                    result.add(departure);
                }
            }
        }
        planRows.put(station.id,new Plan(minute,result));
        return result;
    }

    private static String planKey(Repo.Departure d) { return d.scheduled+"|"+d.trainService+"|"+d.towards; }
    static boolean fresh(Repo.Departure d, long now) {
        return !d.offline && d.fetchedAt > 0 && now-d.fetchedAt >= -60_000 && now-d.fetchedAt <= LIVE_MAX_AGE;
    }

    synchronized List<Repo.Departure> departures(Repo.Stop station, long now, boolean online) {
        String today = DATE.format(Instant.ofEpochMilli(now).atZone(VIENNA).toLocalDate());
        Map<String,Repo.Departure> plan = new LinkedHashMap<>();
        for (Repo.Departure d : planned(station,now,today)) plan.put(planKey(d),d);
        Map<String,Repo.Departure> live = new LinkedHashMap<>();
        for (Map.Entry<String,Snapshot> source : boards.entrySet()) {
            if (!source.getKey().startsWith(station.id+"|")) continue;
            Snapshot board = source.getValue();
            for (Repo.Departure d : board.rows) {
                if (d.offline && board.validUntil.matches("\\d{8}") && board.validUntil.compareTo(today) >= 0)
                    plan.put(planKey(d),d);
                if (online && fresh(d,now)) {
                    Repo.Departure before = live.get(planKey(d));
                    if (before == null || before.fetchedAt <= d.fetchedAt) live.put(planKey(d),d);
                }
            }
        }
        for (Repo.Departure d : live.values()) {
            List<String> matches = new ArrayList<>();
            for (Map.Entry<String,Repo.Departure> entry : plan.entrySet()) {
                Repo.Departure scheduled = entry.getValue();
                if (Math.abs(scheduled.scheduled-d.scheduled) < 60_000 && scheduled.mode.equals(d.mode)
                        && ((!d.trainService.isEmpty() && scheduled.trainService.equals(d.trainService))
                        || (sameLine(scheduled.route,d.route) && Repo.sameDirection(scheduled.towards,d.towards))))
                    matches.add(entry.getKey());
            }
            if (matches.size() == 1) {
                Repo.Departure original = plan.remove(matches.get(0));
                // Keep the scheduled identity so an exact trip stays selected through updates.
                Repo.Departure update = row(d.stopKey,d.mode,original.route,original.towards,
                    d.platform.isEmpty()?original.platform:d.platform,d.nextStop.isEmpty()?original.nextStop:d.nextStop,
                    original.scheduled,original.trainService);
                update.calls=d.calls.isEmpty()?original.calls:d.calls;
                update.operator=d.operator.isEmpty()?original.operator:d.operator;
                update.when=d.when;update.fetchedAt=d.fetchedAt;update.quality=d.quality;update.cancelled=d.cancelled;update.offline=false;
                plan.put(matches.get(0),update);
            } else if (matches.isEmpty()) plan.put(planKey(d),d);
        }
        List<Repo.Departure> result = new ArrayList<>();
        for (Repo.Departure d : plan.values()) if (d.when >= now && d.when <= now+WINDOW) result.add(d);
        result.sort(Comparator.comparingLong(d -> d.when));
        return result;
    }
    static boolean sameLine(String a,String b) { return a.replace(" ","").equalsIgnoreCase(b.replace(" ","")); }
}
