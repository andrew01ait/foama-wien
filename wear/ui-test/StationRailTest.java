package at.foama.wien;

import android.graphics.*;
import android.location.Location;
import android.os.Looper;
import android.view.*;
import android.widget.*;
import org.json.*;
import org.junit.*;
import org.junit.runner.RunWith;
import org.robolectric.*;
import org.robolectric.android.controller.ActivityController;
import org.robolectric.annotation.*;
import java.io.FileOutputStream;
import java.time.Instant;
import java.util.*;
import static org.junit.Assert.*;

@RunWith(RobolectricTestRunner.class) @Config(sdk=34,qualifiers="w227dp-h227dp-round-xhdpi") @LooperMode(LooperMode.Mode.PAUSED)
public class StationRailTest {
    private static final long NOW = Instant.parse("2026-11-28T07:19:00Z").toEpochMilli();
    private Repo repo;
    private Repo.Stop station,rail;
    private static final String DESTINATION = "Wien Praterstern";

    @Before public void setup() {
        RuntimeEnvironment.getApplication().getSharedPreferences("foama",0).edit().clear().commit();
        WatchTestEnvironment.offline();
        repo = new Repo(RuntimeEnvironment.getApplication());
        station = repo.findStop("wl:60201248");
        rail = repo.findStop("rail:at:49:1248");
    }

    @Test public void includesTheRealSiemensstrasseTrainOfflineAndKeepsTheOtherSiemensstrasseSeparate() {
        assertNotNull(rail);
        assertSame(station,repo.railBoards.representative(rail));
        assertNull(repo.railBoards.railAt(repo.findStop("wl:60200495")));
        assertEquals(Arrays.asList(station,rail),repo.stationSources(rail));
        List<Repo.Departure> trains = repo.railBoards.departures(rail,NOW,false);
        assertTrue(trains.stream().anyMatch(d -> d.route.equals("S1") && d.towards.equals(DESTINATION) && !d.platform.isEmpty()));
        assertTrue(trains.stream().allMatch(d -> d.offline && RailBoards.localTrain(d.mode) && d.when>=NOW));
        assertTrue(repo.railBoards.departures(rail,Instant.parse("2028-01-10T07:00:00Z").toEpochMilli(),false).isEmpty());
        assertTrue(repo.favoriteGroups().isEmpty());
    }

    @Test public void aPhoneFavoriteImportsWithItsExactDirectionAndKeepsTheUrbanStopID() throws Exception {
        repo.toggleFavorite(station,"31A","Kagraner Platz","bus");
        Repo.Departure scheduled = repo.railBoards.departures(rail,System.currentTimeMillis(),false).stream()
            .filter(d -> d.route.equals("S1") && d.towards.equals(DESTINATION)).findFirst().orElse(null);
        assertNotNull("The bundled S1 runs toward Praterstern in the current timetable",scheduled);
        JSONObject favorite = new JSONObject().put("stopId",rail.id).put("route","S1").put("towards",DESTINATION).put("mode","sbahn");
        JSONObject data = new JSONObject().put("format","foama-favorites-v2").put("favorites",new JSONArray().put(favorite));
        TransferManager.Preview preview = TransferManager.preview(data,repo);
        assertEquals(0,preview.unknown);
        assertEquals(1,preview.favorites.length());
        repo.mergeTransfer(preview);
        assertEquals(2,repo.favoriteGroups().get(station.id).size());
        assertTrue(repo.hasFavorite(rail,"S 1","Praterstern","sbahn"));
        assertFalse(repo.hasFavorite(rail,"S1","Wien Leopoldau","sbahn"));
        List<Repo.Departure> shown = repo.stationDepartures(station,true,repo.favoriteGroups().get(station.id));
        assertTrue(shown.stream().anyMatch(d -> d.stopKey.equals(rail.id)));
        assertTrue(shown.stream().filter(d -> d.stopKey.equals(rail.id)).allMatch(d -> d.towards.equals(DESTINATION)));
    }

    @Test public void appliesOnlyFreshPredictionAndCancellationAndKeepsTheTimetableWhenOffline() throws Exception {
        Repo.Departure planned = repo.railBoards.departures(rail,NOW,false).stream().filter(d -> d.route.equals("S1") && d.when>NOW+240_000).findFirst().get();
        JSONObject update = new JSONObject().put("route",planned.route).put("scheduledRoute",planned.trainService)
            .put("towards",planned.towards).put("scheduled",iso(planned.when)).put("realtime",iso(planned.when+120_000))
            .put("fetchedAt",iso(NOW)).put("platform","4").put("source","trainboard").put("serviceClass","sbahn");
        RailBoards.Query query = new RailBoards.Query(rail,"","");
        repo.railBoards.accept(query,new JSONObject().put("station",rail.id).put("validUntil","20261212").put("departures",new JSONArray().put(update)));
        Repo.Departure live = sameTrip(planned,NOW,true);
        assertEquals(planned.when+120_000,live.when);
        assertEquals("4",live.platform);
        assertTrue(RailBoards.fresh(live,NOW));
        assertEquals(planned.when,sameTrip(planned,NOW,false).when);
        JSONObject scheduleOnly=new JSONObject(update.toString()).put("source","gtfs");
        scheduleOnly.remove("realtime");
        scheduleOnly.remove("fetchedAt");
        repo.railBoards.accept(query,new JSONObject().put("station",rail.id).put("checkedAt",NOW+60_000)
            .put("validUntil","20261212").put("departures",new JSONArray().put(scheduleOnly)));
        assertEquals(planned.when+120_000,sameTrip(planned,NOW+60_000,true).when);
        assertEquals(NOW,sameTrip(planned,NOW+60_000,true).fetchedAt);
        assertTrue(sameTrip(planned,NOW+181_000,true).offline);
        repo.railBoards.accept(query,new JSONObject().put("station",rail.id).put("departures",new JSONArray().put(update.put("cancelled",true))));
        assertTrue(sameTrip(planned,NOW,true).cancelled);
        assertFalse(sameTrip(planned,NOW,false).cancelled);
    }

    private Repo.Departure sameTrip(Repo.Departure planned,long now,boolean online) {
        return repo.railBoards.departures(rail,now,online).stream().filter(d -> d.scheduled==planned.scheduled
            && d.towards.equals(planned.towards) && d.route.equals(planned.route)).findFirst().get();
    }
    private static String iso(long time) { return Instant.ofEpochMilli(time).toString(); }

    @Test public void railPrefersAVisibleStationAndKeepsOneGlobalRequestInterval() {
        RailBoards.Query query = new RailBoards.Query(rail,"S1",DESTINATION);
        assertNull(repo.railBoards.nextQuery(Collections.emptyList(),0,false));
        assertSame(query,repo.railBoards.nextQuery(Collections.singletonList(query),0,false));
        assertNull(repo.railBoards.nextQuery(Collections.singletonList(query),59_999,false));
        assertNull(repo.railBoards.nextQuery(Collections.singletonList(query),119_999,true));
        assertSame(query,repo.railBoards.nextQuery(Collections.singletonList(query),120_000,true));
    }

    @Test @GraphicsMode(GraphicsMode.Mode.NATIVE) public void compactCardsAndExactDetailsAreTappableOnRoundDisplays() throws Exception {
        for (int size : new int[]{192,227}) {
            RuntimeEnvironment.setQualifiers("w"+size+"dp-h"+size+"dp-round-xhdpi");
            ActivityController<MainActivity> controller = Robolectric.buildActivity(MainActivity.class).create().start();
            try {
                MainActivity app = controller.get();
                Repo.Stop busStop = app.repo.findStop(station.id);
                Location position = new Location("test");
                long now = System.currentTimeMillis();
                position.setLatitude(busStop.lat);position.setLongitude(busStop.lon);position.setTime(now);position.setAccuracy(10);
                app.repo.acceptLocation(position);
                WatchTestEnvironment.withoutTimetable(app.repo);
                Repo.Departure bus = new Repo.Departure();
                bus.stopKey = busStop.id;bus.route="31A";bus.towards="Kagraner Platz";bus.fetchedAt=now;bus.when=now+120_000;
                Repo.Departure train = app.repo.railBoards.departures(app.repo.findStop(rail.id),now,false).get(0);
                app.repo.departures.add(bus);
                if (!app.repo.hasFavorite(busStop,"","")) app.repo.toggleFavorite(busStop,"","");
                app.changeView("fav");
                View decor = app.getWindow().getDecorView();
                layout(decor,size);
                View panel = decor.findViewWithTag("favorite-station:"+station.id);
                assertNotNull(panel);
                TextView s1 = label(panel,train.route), route = label(panel,"31A");
                assertNotNull(s1);assertNotNull(route);
                assertTrue(s1.getWidth()>0 && route.getWidth()>0);
                assertTrue(target(s1).getMinimumHeight() >= 48*decor.getResources().getDisplayMetrics().density);
                ScrollView list = (ScrollView)((ViewGroup)app.findViewById(android.R.id.content)).getChildAt(0);
                list.scrollTo(0, Math.round(108*app.getResources().getDisplayMetrics().density));
                image(decor,size,".local/wear-0100-favorite-"+size+".png");
                assertTrue(target(s1).performClick());
                layout(decor,size);
                assertEquals("detail",app.screen);
                assertNotNull(label(decor,"Nächster Halt"));
                assertNotNull(label(decor,"☆ Als Favorit speichern"));
                image(decor,size,".local/wear-0100-detail-"+size+".png");
                app.navigateBack();
                assertEquals("fav",app.view);
                assertTrue(target(label(decor,station.name)).performClick());
                assertEquals("detail",app.screen);
                assertNotNull(label(decor,train.route));
                assertTrue(target(label(decor,train.route)).performClick());
                app.navigateBack();
                assertEquals("detail",app.screen);
                app.navigateBack();
                assertEquals("home",app.screen);
            } finally { controller.stop().destroy(); }
        }
    }

    private static View target(View view) {
        while (!view.isClickable() && view.getParent() instanceof View) view = (View)view.getParent();
        return view;
    }
    private static TextView label(View view,String text) {
        if (view instanceof TextView && ((TextView)view).getText().toString().equals(text)) return (TextView)view;
        if (view instanceof ViewGroup) for (int i=0;i<((ViewGroup)view).getChildCount();i++) {
            TextView found = label(((ViewGroup)view).getChildAt(i),text);
            if (found!=null) return found;
        }
        return null;
    }
    private static void layout(View view,int size) {
        int px = Math.round(size*view.getResources().getDisplayMetrics().density);
        int exact = View.MeasureSpec.makeMeasureSpec(px,View.MeasureSpec.EXACTLY);
        view.requestLayout();view.measure(exact,exact);view.layout(0,0,px,px);
        Shadows.shadowOf(Looper.getMainLooper()).idle();
    }
    private static void image(View view,int size,String file) throws Exception {
        int px = Math.round(size*view.getResources().getDisplayMetrics().density);
        Bitmap bitmap = Bitmap.createBitmap(px,px,Bitmap.Config.ARGB_8888);
        Canvas canvas = new Canvas(bitmap);
        Path mask = new Path();mask.addCircle(px/2f,px/2f,px/2f,Path.Direction.CW);
        canvas.clipPath(mask);view.draw(canvas);
        try (FileOutputStream out = new FileOutputStream(file)) { bitmap.compress(Bitmap.CompressFormat.PNG,100,out); }
        bitmap.recycle();
    }
}
