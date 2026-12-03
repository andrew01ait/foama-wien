package at.foama.wien;

import android.graphics.*;
import android.os.Looper;
import android.view.*;
import android.widget.*;
import org.json.*;
import org.junit.*;
import org.junit.runner.RunWith;
import org.robolectric.*;
import org.robolectric.annotation.*;
import org.robolectric.android.controller.ActivityController;
import java.io.*;
import java.time.Instant;
import java.util.*;
import java.util.function.BooleanSupplier;
import static org.junit.Assert.*;

@RunWith(RobolectricTestRunner.class) @Config(sdk=34,qualifiers="w227dp-h227dp-round-xhdpi") @LooperMode(LooperMode.Mode.PAUSED)
public class CommuterBoardTest {
    private static final String BUS="wl:60201248", METRO="wl:60200657", RAIL="rail:at:49:1248";
    private Repo repo;

    @Before public void setup() {
        RuntimeEnvironment.getApplication().getSharedPreferences("foama",0).edit().clear().commit();
        WatchTestEnvironment.offline();
        repo=new Repo(RuntimeEnvironment.getApplication());
        WatchTestEnvironment.withoutTimetable(repo);
    }

    @Test public void buildsOneOrderedListWithStationFilteringAndKeepsExistingFavoritesOnReplacement() throws Exception {
        Repo.Departure later=departure(repo,BUS,"31A","Kagraner Platz","bus",7,"Fahrplan");
        Repo.Departure earlier=departure(repo,METRO,"U4","Heiligenstadt","metro",3,"Live");
        departure(repo,BUS,"31A","Großjedlersdorf","bus",2,"Live");
        departure(repo,BUS,"30A","Kagraner Platz","bus",1,"Live");
        JSONObject coach=entry("coach:unknown","coach","N1");
        JSONObject bus=entry(BUS,"local","31A").put("destinations",new JSONArray().put("Kagraner Platz"));
        JSONObject secondBus=entry(BUS,"local","31A").put("operators",new JSONArray().put("Wiener Linien"))
            .put("destinations",new JSONArray().put("Kagraner Platz"));
        CommuterBoard.Preview preview=CommuterBoard.preview(payload("Mein Arbeitsweg",bus,entry(METRO,"local","U4"),coach,secondBus),repo);
        assertEquals(1,preview.skipped);
        assertEquals(Arrays.asList(earlier,later),preview.board.departures(repo));
        assertNull(repo.commuterBoard);
        repo.toggleFavorite(repo.findStop(BUS),"31A","Kagraner Platz","bus");
        repo.saveCommuterBoard(preview.board);
        Repo restored=new Repo(RuntimeEnvironment.getApplication());
        assertEquals("Mein Arbeitsweg",restored.commuterBoard.name);
        assertEquals(1,restored.favorites.size());
        assertNull(CommuterBoard.preview(payload("Fernbus",coach),restored).board);
        assertEquals("Mein Arbeitsweg",restored.commuterBoard.name);
    }

    @Test public void filtersRailByAnIntermediateStopAndOperatorUsingTheOfflineSchedule() throws Exception {
        Repo.Stop rail=repo.findStop(RAIL);
        long now=Instant.parse("2026-11-28T07:20:00Z").toEpochMilli();
        CommuterBoard board=CommuterBoard.preview(payload("S-Bahn",
            entry(RAIL,"rail","S1").put("destinations",new JSONArray().put("Wien Floridsdorf"))
                .put("operators",new JSONArray().put("ÖBB"))),repo).board;
        List<Repo.Departure> rows=repo.railBoards.departures(rail,now,false);
        assertTrue(rows.stream().anyMatch(d -> board.entries.get(0).matches(d) && !d.towards.contains("Floridsdorf")));
        assertTrue(rows.stream().anyMatch(d -> d.route.equals("S1") && !board.entries.get(0).matches(d)));
        String url=new RailBoards.Query(board.entries.get(0)).url("https://foama.example");
        assertTrue(url.contains("linie=S1"));assertTrue(url.contains("ziel=Wien+Floridsdorf"));assertTrue(url.contains("betreiber=%C3%96BB"));
    }

    @Test public void qrFromFavoriteSettingsPreviewsAnEncryptedTableAndCommitsOnlyWhenConfirmed() throws Exception {
        ActivityController<MainActivity> controller=Robolectric.buildActivity(MainActivity.class).create().start().resume();
        MainActivity app=controller.get();
        JSONObject payload=payload("Für das Büro",entry(BUS,"local","31A"),entry(RAIL,"rail","S1"),entry("coach:unknown","coach","N1"));
        List<String> methods=Collections.synchronizedList(new ArrayList<>());
        app.transferConnectionFactory=url -> new TransferManagerTest.Connection(url,"") {
            @Override public InputStream getInputStream() {
                try {
                    String method=getRequestMethod();
                    methods.add(method);
                    JSONObject response=new JSONObject();
                    if (method.equals("POST")) {
                        response.put("expiresAt",System.currentTimeMillis()+600_000);
                        String data=sent.toString("UTF-8");
                        assertTrue(data.contains(CommuterBoard.CAPABILITY));
                        assertFalse(data.contains("journey-favorites-v1"));
                    } else if (method.equals("GET")) response=app.transfer.encrypt(payload).put("status","ready");
                    return new ByteArrayInputStream(response.toString().getBytes(java.nio.charset.StandardCharsets.UTF_8));
                } catch (JSONException | java.io.IOException e) { throw new AssertionError(e); }
                catch (Exception e) { throw new AssertionError(e); }
            }
        };
        try {
            app.repo.toggleFavorite(app.repo.findStop(METRO),"","");
            app.changeView("fav");
            tap(app,"Tafeln");
            assertNotNull(label(decor(app),"Abfahrtstafeln"));
            assertNull(label(decor(app),"Per QR importieren"));
            tap(app,"Einstellungen");
            tap(app,"Favoriten");
            tap(app,"Aus PWA importieren");
            tap(app,"Abfahrtstafeln");
            until(() -> label(decor(app),"Mit der Handy-Kamera scannen")!=null);
            assertEquals(TransferManager.ImportMode.COMMUTER,app.transfer.mode);
            tap(app,"Übernahme prüfen");
            until(() -> app.transferPreview!=null&&app.transferPreview.commuter!=null);
            assertNotNull(label(decor(app),"Für das Büro"));
            assertNotNull(label(decor(app),"1 Eintrag übersprungen"));
            assertNull(app.repo.commuterBoard);
            tap(app,"Tafel übernehmen");
            until(() -> app.screen.equals("home") && "commuter".equals(app.repo.prefs.getString("favoriteView","")));
            assertEquals("Für das Büro",app.repo.commuterBoard.name);
            assertEquals(2,app.repo.commuterBoard.stops().size());
            assertEquals(1,app.repo.favorites.size());
            assertEquals(Arrays.asList("POST","GET","DELETE"),methods);
            assertNull(label(decor(app),"Per QR neu importieren"));
        } finally {controller.pause().stop().destroy();}
    }

    @Test @GraphicsMode(GraphicsMode.Mode.NATIVE) public void watchShowsMinutesAboveClockAndSourceAndSelectableRings() throws Exception {
        ActivityController<MainActivity> controller=Robolectric.buildActivity(MainActivity.class).create().start();
        MainActivity app=controller.get();
        try {
            WatchTestEnvironment.withoutTimetable(app.repo);
            departure(app.repo,METRO,"U4","Heiligenstadt","metro",4,"Live");
            departure(app.repo,BUS,"31A","Kagraner Platz","bus",8,"Fahrplan");
            departure(app.repo,METRO,"U2","Seestadt","metro",18,"Live");
            app.repo.saveCommuterBoard(CommuterBoard.preview(payload("Arbeitsweg",entry(BUS,"local","31A"),entry(METRO,"local","U4, U2")),app.repo).board);
            app.changeView("fav");tap(app,"Tafeln");
            ViewGroup list=decor(app).findViewWithTag("commuter-departures");
            assertNotNull(list);
            assertTrue(list.indexOfChild(touch(label(list,"Heiligenstadt"))) < list.indexOfChild(touch(label(list,"Kagraner Platz"))));
            tap(app,"Heiligenstadt");
            layout(decor(app),227);
            TextView minutes=decor(app).findViewWithTag("departure-countdown"),clock=decor(app).findViewWithTag("departure-clock");
            TextView quality=decor(app).findViewWithTag("departure-quality");
            assertEquals("4′",minutes.getText().toString());
            assertTrue(clock.getText().toString().matches("\\d\\d:\\d\\d"));
            assertTrue(minutes.getTextSize()>clock.getTextSize()*3);
            assertEquals("LIVE",quality.getText().toString());
            assertTrue(WatchTestEnvironment.textBounds(decor(app),minutes).bottom<WatchTestEnvironment.textBounds(decor(app),clock).top);
            assertTrue(WatchTestEnvironment.textBounds(decor(app),clock).bottom<WatchTestEnvironment.textBounds(decor(app),quality).top);
            assertTrue(WatchTestEnvironment.textBounds(decor(app),quality).bottom<decor(app).getHeight());
            screenshot(decor(app),227,".local/wear-0110-details.png");
            app.navigateBack();
            tap(app,"Kagraner Platz");
            quality=decor(app).findViewWithTag("departure-quality");
            assertEquals("FAHRPLAN",quality.getText().toString());
            app.navigateBack();tap(app,"Einstellungen");tap(app,"Abfahrtsanzeige");
            View details=decor(app).findViewWithTag("detail-departure-style-picker");
            assertNotNull(label(decor(app),"Mehrere Halte"));
            assertNotNull(label(decor(app),"Geöffneter Halt"));
            assertTrue(label(details,"Tafel").performClick());
            assertEquals("board",app.repo.prefs.getString(DepartureStyle.DETAIL_KEY,""));
            assertFalse(app.repo.prefs.contains(DepartureStyle.COMMUTER_KEY));
            View commuter=decor(app).findViewWithTag("commuter-departure-style-picker");
            assertTrue(label(commuter,"Ringe").performClick());
            assertEquals("rings",app.repo.prefs.getString(DepartureStyle.COMMUTER_KEY,""));
            assertEquals("board",app.repo.prefs.getString(DepartureStyle.DETAIL_KEY,""));
            app.navigateBack();app.navigateBack();
            assertEquals("home",app.screen);
            layout(decor(app),227);
            ViewGroup rings=decor(app).findViewWithTag("departure-rings");
            assertNotNull(rings);
            assertNotNull(label(rings,"Vollkreis = 30 Min."));
            assertNotNull(label(rings,"Seestadt"));
            assertNotNull(label(rings,"Live"));
            assertNotNull(label(rings,"Fahrplan"));
            assertNull(decor(app).findViewWithTag("commuter-departures"));
            assertEquals(48f,DepartureRingsView.sweep(4),.01f);
            assertEquals(360f,DepartureRingsView.sweep(59),.01f);
            assertEquals(30f,DepartureRingsView.ringRadius(50f,10f,3,0),.01f);
            assertEquals(50f,DepartureRingsView.ringRadius(50f,10f,3,2),.01f);
            ScrollView scroll=(ScrollView)((ViewGroup)app.findViewById(android.R.id.content)).getChildAt(0);
            scroll.scrollTo(0,Math.round(130*app.getResources().getDisplayMetrics().density));
            screenshot(decor(app),227,".local/wear-0110-rings.png");
            int position=scroll.getScrollY();
            assertTrue(decor(app).findViewWithTag("departure-rings-open").performClick());
            android.app.Dialog dialog=org.robolectric.shadows.ShadowDialog.getLatestDialog();
            assertTrue(dialog instanceof DepartureRingDialog);
            assertTrue(dialog.isShowing());
            assertEquals(ViewGroup.LayoutParams.MATCH_PARENT,dialog.getWindow().getAttributes().width);
            assertEquals(ViewGroup.LayoutParams.MATCH_PARENT,dialog.getWindow().getAttributes().height);
            View full=dialog.getWindow().getDecorView().findViewWithTag("departure-rings-fullscreen");
            String summary=full.getContentDescription().toString();
            assertTrue(summary.indexOf("Linie U4")<summary.indexOf("Linie 31A"));
            assertTrue(summary.indexOf("Linie 31A")<summary.indexOf("Linie U2"));
            TextView firstSource=full.findViewWithTag("ring-fullscreen-source-0"),secondSource=full.findViewWithTag("ring-fullscreen-source-1");
            assertEquals("U4 4′ · Live",firstSource.getText().toString());
            assertEquals("31A 8′ · Fahrplan",secondSource.getText().toString());
            assertTrue(summary.contains("8 Minuten, Fahrplan"));
            layout(full,227);
            assertEquals(0,secondSource.getLayout().getEllipsisCount(0));
            screenshot(full,227,".local/wear-0140-full-rings.png");
            assertTrue(full.performClick());
            Shadows.shadowOf(Looper.getMainLooper()).idle();
            assertFalse(dialog.isShowing());
            assertEquals("home",app.screen);
            assertEquals(position,scroll.getScrollY());
            tap(app,"Kagraner Platz");
            layout(decor(app),227);
            assertEquals("8′",((TextView)decor(app).findViewWithTag("departure-countdown")).getText().toString());
            assertNull(decor(app).findViewWithTag("departure-rings"));
        } finally {controller.stop().destroy();}
    }

    @Test @GraphicsMode(GraphicsMode.Mode.NATIVE) public void stationRingsKeepTheirStopAndRespectFavoriteLinesAndDirections() throws Exception {
        repo.prefs.edit().putString(DepartureStyle.KEY,"rings").commit();
        ActivityController<MainActivity> controller=Robolectric.buildActivity(MainActivity.class).create().start();
        MainActivity app=controller.get();
        try {
            Repo.Stop stop=app.repo.findStop(METRO);
            WatchTestEnvironment.withoutTimetable(app.repo);
            departure(app.repo,BUS,"31A","Anderer Halt","bus",1,"Live");
            departure(app.repo,METRO,"D","Ungespeichert","tram",2,"Live");
            departure(app.repo,METRO,"U4","Falsche Richtung","metro",3,"Live");
            departure(app.repo,METRO,"U4","Heiligenstadt","metro",4,"Live");
            departure(app.repo,METRO,"U4","Heiligenstadt","metro",6,"Live");
            departure(app.repo,METRO,"U2","Seestadt","metro",8,"Fahrplan");
            departure(app.repo,METRO,"U4","Heiligenstadt","metro",12,"Live");
            departure(app.repo,METRO,"U2","Seestadt","metro",16,"Fahrplan");
            departure(app.repo,METRO,"U1","Leopoldau","metro",17,"Live");
            app.repo.toggleFavorite(stop,"U4","Heiligenstadt","metro");
            app.repo.toggleFavorite(stop,"U2","Seestadt","metro");
            app.repo.toggleFavorite(stop,"U1","Leopoldau","metro");
            app.repo.toggleFavorite(app.repo.findStop(BUS),"31A","Anderer Halt","bus");
            app.changeView("near");
            assertNull(decor(app).findViewWithTag("departure-rings"));
            app.openConnection(stop,"","");
            assertEquals(Arrays.asList("D","U4","U4"),ringLines(app,METRO));
            app.navigateBack();

            app.changeView("fav");
            assertNull(decor(app).findViewWithTag("departure-rings"));
            tap(app,stop.name);
            assertEquals(Arrays.asList("U4","U2","U1"),ringLines(app,METRO));
            ViewGroup rings=decor(app).findViewWithTag("departure-rings");
            assertNull(label(rings,"Falsche Richtung"));
            assertNull(label(rings,"Ungespeichert"));
            layout(decor(app),227);
            screenshot(decor(app),227,".local/wear-0130-station-rings.png");
            assertTrue(decor(app).findViewWithTag("departure-rings-open").performClick());
            android.app.Dialog fullscreen=org.robolectric.shadows.ShadowDialog.getLatestDialog();
            assertTrue(fullscreen instanceof DepartureRingDialog);
            String description=fullscreen.getWindow().getDecorView().findViewWithTag("departure-rings-fullscreen").getContentDescription().toString();
            assertTrue(description.indexOf("Linie U4")<description.indexOf("Linie U2"));
            assertFalse(description.contains("Linie 31A"));
            app.navigateBack();
            Shadows.shadowOf(Looper.getMainLooper()).idle();
            assertFalse(fullscreen.isShowing());
            assertEquals("detail",app.screen);
            assertTrue(touch(label(rings,"Heiligenstadt")).performClick());
            assertEquals("4′",((TextView)decor(app).findViewWithTag("departure-countdown")).getText().toString());
            assertEquals(Arrays.asList("U4","U2","U1"),ringLines(app,METRO));
            app.navigateBack();
            assertNull(decor(app).findViewWithTag("departure-countdown"));
            app.navigateBack();

            app.repo.toggleFavorite(stop,"U2","Seestadt","metro");
            app.repo.toggleFavorite(stop,"U1","Leopoldau","metro");
            app.changeView("fav");
            tap(app,stop.name);
            assertEquals(Arrays.asList("U4","U4","U4"),ringLines(app,METRO));
            assertNull(label(decor(app).findViewWithTag("departure-rings"),"Falsche Richtung"));
        } finally {controller.stop().destroy();}
    }

    private static List<String> ringLines(MainActivity app,String station) {
        ViewGroup panel=decor(app).findViewWithTag("departure-rings");
        assertNotNull(panel);
        List<String> lines=new ArrayList<>();
        for(int i=0;i<panel.getChildCount();i++){
            View row=panel.getChildAt(i);
            Object stop=row.getTag(at.andrew.foamawien.R.id.station_id);
            if(stop==null)continue;
            assertEquals(station,stop);
            String description=row.getContentDescription().toString();
            lines.add(description.substring(0,description.indexOf(" Richtung ")));
        }
        return lines;
    }

    private static void until(BooleanSupplier condition) throws InterruptedException {
        for (int i=0;i<200&&!condition.getAsBoolean();i++) {Thread.sleep(10);Shadows.shadowOf(Looper.getMainLooper()).idle();}
        assertTrue(condition.getAsBoolean());
    }
    private static JSONObject entry(String id,String kind,String lines) throws JSONException {
        return new JSONObject().put("id",id).put("kind",kind).put("city","wien").put("line",lines);
    }
    private static JSONObject payload(String name,JSONObject... entries) throws JSONException {
        return new JSONObject().put("format",CommuterBoard.FORMAT)
            .put("board",new JSONObject().put("id","arbeitsweg").put("name",name).put("stations",new JSONArray(Arrays.asList(entries))));
    }
    private static Repo.Departure departure(Repo repo,String stop,String line,String direction,String mode,int minutes,String quality) {
        Repo.Departure d=new Repo.Departure();
        d.fetchedAt=System.currentTimeMillis();d.when=d.fetchedAt+minutes*60_000;d.scheduled=d.when;
        d.stopKey=stop;d.route=line;d.towards=direction;d.mode=mode;d.quality=quality;
        repo.departures.add(d);
        return d;
    }
    private static ViewGroup decor(MainActivity app) {return (ViewGroup)app.getWindow().getDecorView();}
    private static TextView label(View parent,String label) {
        if (parent instanceof TextView && ((TextView)parent).getText().toString().equals(label)) return (TextView)parent;
        if (parent instanceof ViewGroup) for (int i=0;i<((ViewGroup)parent).getChildCount();i++) {
            TextView found=label(((ViewGroup)parent).getChildAt(i),label);
            if (found!=null) return found;
        }
        return null;
    }
    private static View touch(View view) {
        assertNotNull(view);
        while (!view.isClickable() && view.getParent() instanceof View) view=(View)view.getParent();
        return view;
    }
    private static void tap(MainActivity app,String name) {assertTrue(name,touch(name.equals("Einstellungen")?WatchTestEnvironment.settingsEntry(app):label(decor(app),name)).performClick());}
    private static void layout(View view,int size) {
        int px=Math.round(size*view.getResources().getDisplayMetrics().density);
        int exact=View.MeasureSpec.makeMeasureSpec(px,View.MeasureSpec.EXACTLY);
        view.requestLayout();view.measure(exact,exact);view.layout(0,0,px,px);
        Shadows.shadowOf(Looper.getMainLooper()).idle();
    }
    private static void screenshot(View view,int size,String file) throws Exception {
        int px=Math.round(size*view.getResources().getDisplayMetrics().density);
        Bitmap bitmap=Bitmap.createBitmap(px,px,Bitmap.Config.ARGB_8888);
        Canvas canvas=new Canvas(bitmap);
        Path mask=new Path();mask.addCircle(px/2f,px/2f,px/2f,Path.Direction.CW);
        canvas.clipPath(mask);view.draw(canvas);
        try (FileOutputStream out=new FileOutputStream(file)) {bitmap.compress(Bitmap.CompressFormat.PNG,100,out);}
        bitmap.recycle();
    }
}
