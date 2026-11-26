package at.foama.wien;

import java.time.Instant;
import java.util.Collections;
import java.util.List;
import org.json.JSONArray;
import org.json.JSONObject;
import org.junit.Test;
import org.junit.runner.RunWith;
import org.robolectric.RobolectricTestRunner;
import org.robolectric.RuntimeEnvironment;
import org.robolectric.annotation.Config;
import static org.junit.Assert.*;

@RunWith(RobolectricTestRunner.class) @Config(sdk=34)
public class BadnerBahnTest {
    @Test public void southernStopHasOneLineAndOldFavoriteFindsLiveForecast() throws Exception {
        Repo repo = new Repo(RuntimeEnvironment.getApplication());
        Repo.Stop stop = repo.findStop("wl:60205201");
        assertNotNull(stop);
        assertEquals("tram", stop.routeModes.get("LB"));
        assertTrue(repo.matchesModes(stop));
        assertTrue(repo.requestIds(Collections.singletonList(stop), false).contains("5909"));

        repo.mergeFavorites(new JSONArray()
            .put(new JSONObject().put("stopId", stop.id).put("route", "WLB").put("towards", "Baden Josefsplatz"))
            .put(new JSONObject().put("stopId", stop.id).put("route", "LB").put("towards", "Baden Josefspl.")), true);
        assertEquals(1, repo.favorites.size());
        assertEquals("LB", repo.favorites.get(0).route);
        long now = System.currentTimeMillis();
        JSONObject departure = new JSONObject().put("departureTime", new JSONObject()
            .put("timePlanned", Instant.ofEpochMilli(now + 300_000).toString())
            .put("timeReal", Instant.ofEpochMilli(now + 420_000).toString()));
        JSONObject line = new JSONObject().put("name", "WLB").put("type", "ptTramWLB").put("towards", "Baden Josefspl.")
            .put("departures", new JSONObject().put("departure", new JSONArray().put(departure)));
        JSONObject monitor = new JSONObject().put("lines", new JSONArray().put(line))
            .put("locationStop", new JSONObject().put("properties", new JSONObject().put("attributes", new JSONObject().put("rbl", "5909"))));
        JSONObject payload = new JSONObject().put("data", new JSONObject().put("monitors", new JSONArray().put(monitor)))
            .put("message", new JSONObject().put("serverTime", Instant.ofEpochMilli(now).toString()));
        repo.mergeMonitor(payload, Collections.singletonList(stop), Collections.singletonList("5909"), now);

        List<List<Repo.Departure>> rows = repo.connections(stop, "WLB", "Baden Josefsplatz", true, "tram");
        assertEquals(1, rows.size());
        assertEquals("LB", rows.get(0).get(0).route);
        assertEquals("LIVE", repo.quality(rows.get(0).get(0)));
    }
}
