package at.foama.wien;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;
import java.text.Normalizer;
import java.util.*;

/** A single confirmed copy of a PWA board. Its entries keep their original station IDs. */
final class CommuterBoard {
    static final String CAPABILITY = "commuter-board-v1", FORMAT = "foama-commuter-board-v1";
    static final String KEY = "commuterBoard.v1";
    static final int MAX_STATIONS = 6, MAX_ROWS = 24;
    final String id, name;
    final List<Entry> entries;

    private CommuterBoard(String id, String name, List<Entry> entries) {
        this.id=id;this.name=name;this.entries=Collections.unmodifiableList(entries);
    }

    static final class Entry {
        final Repo.Stop stop;
        final String kind;
        final List<String> lines, destinations, operators;
        Entry(Repo.Stop stop, String kind, List<String> lines, List<String> destinations, List<String> operators) {
            this.stop=stop;this.kind=kind;this.lines=lines;this.destinations=destinations;this.operators=operators;
        }
        JSONObject toJson() throws JSONException {
            return new JSONObject().put("id",stop.id).put("city",stop.city).put("kind",kind)
                .put("line",String.join(", ",lines)).put("destinations",new JSONArray(destinations))
                .put("operators",new JSONArray(operators));
        }
        boolean matches(Repo.Departure departure) {
            if (!lines.isEmpty() && lines.stream().noneMatch(line -> matchesLine(line,departure,kind.equals("rail")))) return false;
            if (!operators.isEmpty() && operators.stream().noneMatch(name -> operatorKey(name).equals(operator(departure,stop)))) return false;
            if (destinations.isEmpty()) return true;
            for (String name : destinations) {
                if (matchesName(name,departure.towards) || matchesName(name,departure.nextStop)) return true;
                for (String call : departure.calls) if (matchesName(name,call)) return true;
            }
            return false;
        }
    }

    static final class Preview {
        final CommuterBoard board;
        final int skipped;
        Preview(CommuterBoard board, int skipped) { this.board=board;this.skipped=skipped; }
    }

    static Preview preview(JSONObject payload, Repo repo) throws JSONException {
        if (!FORMAT.equals(payload.optString("format"))) throw new IllegalArgumentException("Keine Pendler-Tafel");
        return parse(payload.getJSONObject("board"),repo);
    }

    static Preview parse(JSONObject value, Repo repo) throws JSONException {
        String id = value.optString("id"), name = cleanText(value.opt("name"),55);
        JSONArray rows = value.optJSONArray("stations");
        if (!id.matches("(?i)[a-z0-9-]{1,50}") || name.isEmpty() || rows == null || rows.length()>MAX_STATIONS)
            throw new IllegalArgumentException("Ungültige Pendler-Tafel");
        List<Entry> parsed = new ArrayList<>();
        Set<String> seen = new HashSet<>();
        for (int i=0;i<rows.length();i++) {
            JSONObject row = rows.optJSONObject(i);
            if (row == null) continue;
            Repo.Stop stop = repo.findStop(row.optString("id"));
            String kind = row.optString("kind");
            if (stop == null || !stop.city.equals(row.optString("city")) || !CityProfiles.valid(stop.city)) continue;
            boolean supported = kind.equals("rail") && RailBoards.isRail(stop)
                || kind.equals("local") && Arrays.asList("wl","transitous").contains(stop.provider);
            if (!supported) continue;
            Entry entry = new Entry(stop,kind,texts(new JSONArray(Arrays.asList(row.optString("line").split(","))),5,40),
                texts(row.optJSONArray("destinations"),5,90),texts(row.optJSONArray("operators"),24,90));
            if (seen.add(entry.toJson().toString())) parsed.add(entry);
        }
        return new Preview(parsed.isEmpty()?null:new CommuterBoard(id,name,parsed),rows.length()-parsed.size());
    }

    JSONObject toJson() throws JSONException {
        JSONArray stations = new JSONArray();
        for (Entry entry : entries) stations.put(entry.toJson());
        return new JSONObject().put("id",id).put("name",name).put("stations",stations);
    }

    List<Repo.Stop> stops() {
        LinkedHashSet<Repo.Stop> unique = new LinkedHashSet<>();
        for (Entry entry : entries) unique.add(entry.stop);
        return new ArrayList<>(unique);
    }

    List<Repo.Departure> departures(Repo repo) {
        Map<String,Repo.Departure> unique = new LinkedHashMap<>();
        for (Entry entry : entries) {
            for (List<Repo.Departure> group : repo.connections(entry.stop,"","",true)) {
                for (Repo.Departure row : group) {
                    if (!entry.matches(row)) continue;
                    String key = row.stopKey+"|"+row.mode+"|"+lineKey(row.route)+"|"+stationWords(row.towards)
                        +"|"+(row.scheduled>0?row.scheduled:row.when);
                    Repo.Departure existing = unique.get(key);
                    if (existing == null || rank(repo,row)>rank(repo,existing)) unique.put(key,row);
                }
            }
        }
        List<Repo.Departure> rows = new ArrayList<>(unique.values());
        rows.sort(Comparator.comparingLong((Repo.Departure d) -> d.when).thenComparing(d -> d.stopKey).thenComparing(d -> d.route));
        return rows.subList(0,Math.min(rows.size(),MAX_ROWS));
    }

    private static int rank(Repo repo, Repo.Departure row) {
        if (row.cancelled) return 3;
        String quality = repo.quality(row);
        return quality.equals("LIVE")?2:quality.equals("FAHRPLAN")?1:0;
    }

    private static String cleanText(Object value, int max) {
        if (!(value instanceof String)) return "";
        String safe = ((String)value).replaceAll("[\\p{Cntrl}]"," ").trim();
        return safe.substring(0,Math.min(max,safe.length()));
    }
    private static List<String> texts(JSONArray rows, int limit, int chars) {
        Set<String> result = new LinkedHashSet<>();
        if (rows!=null) for (int i=0;i<Math.min(rows.length(),limit);i++) {
            String value = cleanText(rows.opt(i),chars);
            if (!value.isEmpty()) result.add(value);
        }
        return Collections.unmodifiableList(new ArrayList<>(result));
    }

    private static String lineKey(String value) {
        return value.toLowerCase(Locale.ROOT).trim().replaceFirst("^(flixbus|stadtbus|regionalbus)\\s+","").replaceAll("\\s+","");
    }
    private static boolean matchesLine(String line, Repo.Departure row, boolean train) {
        String wanted = lineKey(line);
        for (String candidate : Arrays.asList(row.route,row.trainService)) {
            String route = lineKey(candidate);
            if (wanted.equals(route)) return true;
            if (train && wanted.matches("[a-z]+") && route.startsWith(wanted) && route.length()>wanted.length()
                    && Character.isDigit(route.charAt(wanted.length()))) return true;
            if (train && wanted.matches("\\d+") && route.matches("[a-z]+"+wanted)) return true;
        }
        return false;
    }
    private static String stationWords(String value) {
        String cleaned = Normalizer.normalize(value.toLowerCase(Locale.ROOT).replace("ß","ss"),Normalizer.Form.NFKD)
            .replaceAll("\\p{M}+","").replaceAll("\\bvienna\\b","wien").replaceAll("\\bsalzburg south\\b","salzburg sud")
            .replaceAll("\\b(hbf|central station)\\b","hauptbahnhof").replaceAll("\\b(bahnhof|bahnhst|bahnhaltestelle)\\b"," ");
        return cleaned.replaceAll("[^a-z0-9]+"," ").trim();
    }
    private static boolean matchesName(String filter, String place) {
        String words = stationWords(filter);
        return !words.isEmpty() && (" "+stationWords(place)+" ").contains(" "+words+" ");
    }
    private static String operatorKey(String value) {
        String key = Normalizer.normalize(value,Normalizer.Form.NFKC).toLowerCase(Locale.ROOT).trim();
        if (key.matches(".*(öbb|oebb|\\bobb\\b|österreichische bundesbahnen).*")) return "öbb";
        if (key.contains("westbahn")) return "westbahn";
        if (key.contains("wiener lokalbahnen")) return "wiener lokalbahnen";
        if (key.contains("wiener linien")) return "wiener linien";
        if (key.contains("salzburg ag")) return "salzburg ag";
        if (key.contains("linz ag")) return "linz ag";
        if (key.contains("holding graz") || key.contains("graz linien")) return "graz linien";
        if (key.contains("postbus")) return "postbus";
        if (key.contains("raaberbahn") || key.contains("gysev")) return "raaberbahn";
        if (key.contains("české dráhy") || key.matches(".*\\bčd\\b.*")) return "čd";
        if (key.contains("deutsche bahn") || key.contains("db fernverkehr")) return "db";
        return key;
    }
    private static String operator(Repo.Departure departure, Repo.Stop stop) {
        if (!departure.operator.isEmpty()) return operatorKey(departure.operator);
        if (stop.provider.equals("wl")) return departure.route.equals("LB")?"wiener lokalbahnen":"wiener linien";
        return "";
    }
}
