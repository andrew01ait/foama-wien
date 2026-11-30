package at.foama.wien;

import org.json.JSONArray;
import org.json.JSONObject;
import java.io.IOException;
import java.time.Instant;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;

/** Current public Wiener Linien notices, independent of push registration. */
final class DisruptionFeed {
    static final long REFRESH_MS = 120_000;
    private static final long MAX_AGE_MS = 15 * 60_000;

    static final class Notice {
        final String title, description, lines;
        final long start, end;
        final boolean equipment;

        Notice(JSONObject row) {
            title = row.optString("title", "").trim();
            description = row.optString("description", "").trim();
            String category = row.optString("category");
            equipment = category.equals("aufzugsinfo") || category.equals("fahrtreppeninfo");
            start = timestamp(row.optString("start"));
            end = timestamp(row.optString("end"));
            List<String> names = new ArrayList<>();
            JSONArray affected = row.optJSONArray("lines");
            if (affected != null) for (int i = 0; i < Math.min(affected.length(), 12); i++) {
                String line = affected.optString(i, "").trim();
                if (!line.isEmpty()) names.add(line);
            }
            lines = String.join(" · ", names);
        }
    }

    final long checkedAt;
    private final List<Notice> notices;

    private DisruptionFeed(long checkedAt, List<Notice> notices) {
        this.checkedAt = checkedAt;
        this.notices = notices;
    }

    static DisruptionFeed fetch(RequestScope scope) throws Exception {
        String json = Repo.jsonHttp(BuildConfig.FOAMA_BASE_URL + "/api/disruptions", "GET", null, scope);
        return parse(new JSONObject(json), System.currentTimeMillis());
    }

    static DisruptionFeed parse(JSONObject response, long now) throws Exception {
        long checkedAt = response.optLong("checkedAt");
        if (!"Wiener Linien".equals(response.optString("source")) || !recent(checkedAt, now))
            throw new IOException("Ungültiger Datenstand");
        JSONArray rows = response.getJSONArray("notices");
        List<Notice> notices = new ArrayList<>();
        for (int i = 0; i < Math.min(rows.length(), 200); i++) {
            JSONObject row = rows.optJSONObject(i);
            if (row == null || row.optBoolean("resolved") || row.optBoolean("expired")) continue;
            Notice notice = new Notice(row);
            if (!notice.title.isEmpty() && (!row.optBoolean("planned") || notice.start > 0))
                notices.add(notice);
        }
        return new DisruptionFeed(checkedAt, notices);
    }

    boolean usable(long now) { return recent(checkedAt, now); }

    List<Notice> current(boolean equipment, long now) {
        List<Notice> result = new ArrayList<>();
        for (Notice notice : notices) {
            if (equipment == notice.equipment && notice.start <= now && (notice.end == 0 || now < notice.end))
                result.add(notice);
        }
        result.sort(Comparator.comparingLong((Notice notice) -> notice.start).reversed());
        return result;
    }

    private static boolean recent(long checkedAt, long now) {
        return checkedAt > 0 && checkedAt <= now + 60_000 && now - checkedAt <= MAX_AGE_MS;
    }

    private static long timestamp(String value) {
        try { return Instant.parse(value).toEpochMilli(); }
        catch (DateTimeParseException ignored) { return 0; }
    }
}
