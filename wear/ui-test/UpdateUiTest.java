package at.foama.wien;

import org.junit.*;
import static org.junit.Assert.*;
import org.junit.runner.RunWith;
import org.robolectric.*;
import org.robolectric.android.controller.ActivityController;
import org.robolectric.annotation.*;
import android.content.*;
import android.content.pm.PackageInfo;
import android.content.pm.PackageInstaller;
import android.content.pm.PackageManager;
import android.content.pm.Signature;
import android.content.pm.SigningInfo;
import android.content.res.Configuration;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Path;
import android.os.Looper;
import android.provider.Settings;
import android.view.*;
import android.widget.TextView;
import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.*;
import org.json.JSONArray;
import org.json.JSONObject;

@RunWith(RobolectricTestRunner.class) @Config(sdk=34, qualifiers="w227dp-h227dp-round-xhdpi")
@LooperMode(LooperMode.Mode.PAUSED)
public class UpdateUiTest {
    private ActivityController<MainActivity> controller;
    private MainActivity app;
    private volatile Fake apk;
    private int requests;
    private static final String NEXT = "0.99.1";
    private static final String NOTE = "Neuer Fortschrittsring beim Download.";
    private static final String VALID_HASH = "9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08";

    private static final class Fake extends HttpURLConnection {
        final byte[] body;
        final boolean blocked;
        final int status;
        final CountDownLatch release = new CountDownLatch(1);
        volatile boolean disconnected;

        Fake(URL url, String body, boolean blocked, int status) {
            super(url);
            this.body = body.getBytes(StandardCharsets.UTF_8);
            this.blocked = blocked;
            this.status = status;
        }
        public int getResponseCode() throws IOException {
            if (blocked) try {
                if (!release.await(15, TimeUnit.SECONDS)) throw new IOException("test timeout");
            } catch (InterruptedException e) {
                throw new InterruptedIOException();
            }
            return status;
        }
        public InputStream getInputStream() { return new ByteArrayInputStream(body); }
        public void connect() {}
        public boolean usingProxy() { return false; }
        public void disconnect() { disconnected = true; release.countDown(); }
    }

    @Before public void setup() {
        RuntimeEnvironment.getApplication().getSharedPreferences("foama",0).edit().clear().commit();
        controller = Robolectric.buildActivity(MainActivity.class).create().start();
        app = controller.get();
        app.repo.nextFetchElapsed = Long.MAX_VALUE;
        WatchTestEnvironment.withoutTimetable(app.repo);
        allowInstall(true);
        assertTrue(WatchTestEnvironment.settingsEntry(app).performClick());
        click(root(), "App & Updates");
        controller.resume();
    }

    @After public void cleanup() {
        controller.pause().stop().destroy();
        if (apk != null) apk.release.countDown();
    }

    private View root() { return app.getWindow().getDecorView(); }
    private View root(WearUpdateDialog dialog) { return dialog.getWindow().getDecorView(); }
    private void allowInstall(boolean allowed) { Shadows.shadowOf(app.getPackageManager()).setCanRequestPackageInstalls(allowed); }

    private TextView find(View view, String label) {
        if (view instanceof TextView && ((TextView) view).getText().toString().equals(label)) return (TextView) view;
        if (view instanceof ViewGroup) for (int i=0; i<((ViewGroup) view).getChildCount(); i++) {
            TextView child = find(((ViewGroup) view).getChildAt(i),label);
            if (child != null) return child;
        }
        return null;
    }

    private void click(View root, String label) {
        View view = find(root,label);
        assertNotNull(label,view);
        while (!view.isClickable() && view.getParent() instanceof View) view = (View) view.getParent();
        assertTrue(view.performClick());
    }

    private Object field(String name) throws Exception {
        java.lang.reflect.Field field = WearAppUpdates.class.getDeclaredField(name);
        field.setAccessible(true);
        return field.get(app.appUpdates);
    }

    private void completeIo() throws Exception {
        ((Future<?>) field("updateRequest")).get(5,TimeUnit.SECONDS);
        idle();
    }
    private void idle() { Shadows.shadowOf(Looper.getMainLooper()).idle(); }
    private boolean awake(Window window) { return (window.getAttributes().flags & WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON) != 0; }
    private WearUpdateDialog dialog() throws Exception { return (WearUpdateDialog) field("updateDialog"); }

    private WearUpdateDialog offer(boolean block) throws Exception {
        return offer(block, String.join("", java.util.Collections.nCopies(64, "0")), 4);
    }

    private WearUpdateDialog offer(boolean block, String hash, long bytes) throws Exception {
        String feed = new JSONObject().put("wearVersionCode",BuildConfig.VERSION_CODE+1).put("wearVersion",NEXT)
            .put("wearApkUrl","/apk/next.apk").put("wearApkBytes",bytes).put("wearApkSha256",hash)
            .put("wearReleaseNotes",new JSONArray().put(NOTE)).toString();
        app.appUpdates.updateConnectionFactory = url -> {
            requests++;
            if (url.getPath().equals("/update.json")) return new Fake(url,feed,false,200);
            apk = new Fake(url,"test",block,200);
            return apk;
        };
        app.appUpdates.checkUpdate();
        completeIo();
        assertNotNull(dialog());
        assertTrue(dialog().isShowing());
        return dialog();
    }

    private WearUpdateDialog download() throws Exception {
        WearUpdateDialog view = offer(true);
        assertEquals(1,requests);
        click(root(view),"Aktualisieren");
        idle();
        assertSame(view,dialog());
        assertNotNull(find(root(view),"Download läuft"));
        assertTrue(awake(view.getWindow()));
        assertTrue(awake(app.getWindow()));
        return view;
    }

    @Test public void checkingAnUpdateOnlyDownloadsAfterConfirmation() throws Exception {
        WearUpdateDialog view = offer(false);
        assertEquals(1, requests);
        click(root(view), "Später");
        idle();
        assertEquals(1, requests);
        view = offer(false);
        assertEquals(2, requests);
        click(root(view), "Aktualisieren");
        completeIo();
        assertEquals(3, requests);
        assertEquals(0, app.repo.journeys.all().length());
    }

    @Test public void visibleDownloadStaysAwakeDuringIdleAndBriefPauseUntilStopped() throws Exception {
        WearUpdateDialog view = download();
        RequestScope scope = (RequestScope) field("updateScope");
        Shadows.shadowOf(Looper.getMainLooper()).idleFor(65,TimeUnit.SECONDS);
        assertTrue(view.isShowing());
        assertTrue(awake(view.getWindow()));
        assertFalse(scope.isCancelled());
        controller.pause();
        assertFalse(app.active);
        assertFalse(scope.isCancelled());
        assertTrue(awake(view.getWindow()));
        assertTrue(awake(app.getWindow()));
        controller.resume();
        assertTrue(app.active);
        assertTrue(view.isShowing());
        assertFalse(scope.isCancelled());
        controller.pause().stop();
        assertTrue(scope.isCancelled());
        assertClosed(view);
    }

    @Test public void explicitCancelReleasesBothWindowsAndCannotInstallLateBytes() throws Exception {
        WearUpdateDialog view = download();
        RequestScope scope = (RequestScope) field("updateScope");
        click(root(view),"Abbrechen");
        idle();
        assertTrue(scope.isCancelled());
        assertClosed(view);
        assertNull(Shadows.shadowOf(app).getNextStartedActivity());
        assertTrue(app.getPackageManager().getPackageInstaller().getMySessions().isEmpty());
    }

    @Test public void hashFailureClosesProgressAndOffersRetry() throws Exception {
        WearUpdateDialog view = offer(false);
        click(root(view),"Aktualisieren");
        completeIo();
        assertClosed(view);
        assertTrue(apk.disconnected);
        assertNotNull(find(root(),"Download oder Paketprüfung fehlgeschlagen."));
        assertNotNull(find(root(),"Erneut versuchen"));
        assertTrue(app.getPackageManager().getPackageInstaller().getMySessions().isEmpty());
    }

    @Test public void powerOffCancelsDownloadWithoutWakingOrRelaunchingApp() throws Exception {
        WearUpdateDialog view = download();
        RequestScope scope = (RequestScope) field("updateScope");
        app.sendBroadcast(new Intent(Intent.ACTION_SCREEN_OFF));
        idle();
        assertTrue(scope.isCancelled());
        assertClosed(view);
        assertFalse(app.active);
        assertNull(Shadows.shadowOf(app).getNextStartedActivity());
    }

    @Test public void aStalledDownloadHasBoundedAwakeTimeAndCanBeRetried() throws Exception {
        WearUpdateDialog view = download();
        RequestScope scope = (RequestScope) field("updateScope");
        Shadows.shadowOf(Looper.getMainLooper()).idleFor(WearAppUpdates.UPDATE_TIMEOUT_MS,TimeUnit.MILLISECONDS);
        assertTrue(scope.isCancelled());
        assertClosed(view);
        assertNotNull(find(root(),"Update dauert zu lange."));
        offer(false);
        assertTrue(awake(app.getWindow()));
    }

    @Test public void offerShowsVersionSizeAndExpandableNotesWithoutDownloading() throws Exception {
        WearUpdateDialog view = offer(false, VALID_HASH, 7_829_924);
        assertNotNull(find(root(view),NEXT));
        assertNotNull(find(root(view),"Von "+BuildConfig.VERSION_NAME+" · 7,8\u00a0MB"));
        assertFalse(find(root(view),"•  "+NOTE).isShown());
        click(root(view),"Was ist neu?");
        assertTrue(find(root(view),"•  "+NOTE).isShown());
        click(root(view),"Später");
        idle();
        assertEquals(1,requests);
        assertClosed(view);
    }

    @Test public void currentVersionAndUnavailableFeedHaveDistinctResults() throws Exception {
        app.appUpdates.updateConnectionFactory = url -> new Fake(url, "{\"wearVersionCode\":"+BuildConfig.VERSION_CODE+"}",false,200);
        app.appUpdates.checkUpdate();
        completeIo();
        assertNotNull(find(root(),"Auf dem neuesten Stand"));
        assertNull(dialog());

        app.appUpdates.updateConnectionFactory = url -> new Fake(url,"{}",false,200);
        app.appUpdates.checkUpdate();
        completeIo();
        assertNotNull(find(root(),"Update-Suche fehlgeschlagen"));

        app.appUpdates.updateConnectionFactory = url -> new Fake(url,"",false,503);
        app.appUpdates.checkUpdate();
        completeIo();
        assertNotNull(find(root(),"Update-Suche fehlgeschlagen"));
        assertNotNull(find(root(),"Erneut versuchen"));
        assertNull(dialog());
    }

    @Test public void installationPermissionIsRequestedBeforeDownloadingAndContinuesAfterGrant() throws Exception {
        allowInstall(false);
        WearUpdateDialog view = offer(true);
        click(root(view),"Aktualisieren");
        assertNotNull(find(root(view),"Installation erlauben"));
        assertEquals(1,requests);
        click(root(view),"Android öffnen");
        assertClosed(view);
        Intent settings = Shadows.shadowOf(app).getNextStartedActivity();
        assertEquals(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,settings.getAction());
        assertEquals("package:"+app.getPackageName(),settings.getDataString());

        controller.pause().stop().restart().start().resume();
        assertNotNull(find(root(dialog()),"Freigabe fehlt"));
        assertEquals(1,requests);
        click(root(dialog()),"Android öffnen");
        controller.pause().stop();
        allowInstall(true);
        controller.restart().start().resume();
        assertNotNull(find(root(dialog()),"Download läuft"));
        assertNotNull(field("updateRequest"));
        assertTrue(awake(app.getWindow()));
    }

    @Test public void verifiedDownloadHandsOffToAndroidAndShowsAnInstallerCancellation() throws Exception {
        PackageManager pm = app.getPackageManager();
        PackageInfo installed = pm.getPackageInfo(app.getPackageName(),0);
        installed.setLongVersionCode(BuildConfig.VERSION_CODE);
        installed.signingInfo = new SigningInfo();
        Shadows.shadowOf(installed.signingInfo).setSignatures(new Signature[]{new Signature("abcd")});
        Shadows.shadowOf(pm).installPackage(installed);
        PackageInfo candidate = new PackageInfo();
        candidate.packageName = installed.packageName;
        candidate.setLongVersionCode(BuildConfig.VERSION_CODE+1);
        candidate.signingInfo = installed.signingInfo;
        Shadows.shadowOf(pm).setPackageArchiveInfo(new File(app.getCacheDir(),"updates/foama-wien-part.apk").getAbsolutePath(),candidate);

        WearUpdateDialog view = offer(false,VALID_HASH,4);
        click(root(view),"Aktualisieren");
        completeIo();
        completeIo();
        assertClosed(view);
        assertEquals("In Android bestätigen",field("updateMessage"));
        assertNotNull(find(root(),"In Android bestätigen"));
        PackageInstaller installer = pm.getPackageInstaller();
        assertEquals(1,installer.getMySessions().size());
        int id = installer.getMySessions().get(0).getSessionId();
        UpdateReceiver receiver = new UpdateReceiver();
        receiver.onReceive(app,installerResult(id,PackageInstaller.STATUS_PENDING_USER_ACTION)
            .putExtra(Intent.EXTRA_INTENT,new Intent("android.test.CONFIRM_UPDATE")));
        assertEquals("android.test.CONFIRM_UPDATE",Shadows.shadowOf(app).getNextStartedActivity().getAction());
        receiver.onReceive(app,installerResult(id,PackageInstaller.STATUS_FAILURE_ABORTED));
        assertNotNull(find(root(),"Installation abgebrochen"));
        assertNotNull(find(root(),"Auf Update prüfen"));
        assertNull(field("updateScope"));
    }

    @Test public void missingAndroidConfirmationCannotLeaveAppWaitingOrAwake() throws Exception {
        WearUpdateDialog view = download();
        Context missingInstaller = new ContextWrapper(app) {
            @Override public void startActivity(Intent intent) { throw new ActivityNotFoundException("No installer"); }
        };
        File staged = new File(app.getCacheDir(),"staging-test.apk");
        try (FileOutputStream out = new FileOutputStream(staged)) { out.write(new byte[]{1,2,3,4}); }
        Updater.requestInstall(app,staged,new RequestScope());
        staged.delete();
        PackageInstaller installer = app.getPackageManager().getPackageInstaller();
        int id = installer.getMySessions().get(0).getSessionId();
        new UpdateReceiver().onReceive(missingInstaller,installerResult(id,PackageInstaller.STATUS_PENDING_USER_ACTION)
            .putExtra(Intent.EXTRA_INTENT,new Intent("missing.installer")));
        idle();
        assertClosed(view);
        assertNotNull(find(root(),"Installation fehlgeschlagen"));
        assertTrue(installer.getMySessions().isEmpty());
    }

    @Test @Config(qualifiers="w192dp-h192dp-round-xhdpi") @GraphicsMode(GraphicsMode.Mode.NATIVE)
    public void compactUpdateScreensKeepVersionProgressAndPrimaryActionLegible() throws Exception {
        Configuration large = new Configuration(app.getResources().getConfiguration());
        large.fontScale = 1.3f;
        app.getResources().updateConfiguration(large,app.getResources().getDisplayMetrics());
        WearUpdateDialog view = offer(true, VALID_HASH, 7_829_924);
        render(view,"offer");
        assertEquals(1,find(root(view),NEXT).getLayout().getLineCount());
        assertEquals(1,find(root(view),"Von "+BuildConfig.VERSION_NAME+" · 7,8\u00a0MB").getLayout().getLineCount());
        assertEquals(1,find(root(view),"Aktualisieren").getLayout().getLineCount());
        click(root(view),"Aktualisieren");
        view.progress(3_300_000, 7_829_924);
        render(view,"download");
        assertNotNull(find(root(view),"42 %"));
        view.progress(7_829_924, 7_829_924);
        view.verifying();
        render(view,"verify");
        assertEquals(1,find(root(view),"100 %").getLayout().getLineCount());
        assertNotNull(find(root(view),"Version und Signatur"));
        view.preparing();
        render(view,"prepare");
    }

    private void render(WearUpdateDialog view,String state) throws IOException {
        View decor = root(view);
        int pixels = app.getResources().getDisplayMetrics().widthPixels;
        decor.forceLayout();
        decor.measure(View.MeasureSpec.makeMeasureSpec(pixels,View.MeasureSpec.EXACTLY),View.MeasureSpec.makeMeasureSpec(pixels,View.MeasureSpec.EXACTLY));
        decor.layout(0,0,pixels,pixels);
        Bitmap bitmap = Bitmap.createBitmap(pixels,pixels,Bitmap.Config.ARGB_8888);
        Canvas canvas = new Canvas(bitmap);
        Path round = new Path();
        round.addCircle(pixels/2f,pixels/2f,pixels/2f,Path.Direction.CW);
        canvas.clipPath(round);
        decor.draw(canvas);
        try (OutputStream out = new FileOutputStream(".local/wear-0141-"+state+"-192.png")) {
            bitmap.compress(Bitmap.CompressFormat.PNG,100,out);
        }
        bitmap.recycle();
    }

    private Intent installerResult(int id,int status) {
        return new Intent().putExtra(PackageInstaller.EXTRA_SESSION_ID,id).putExtra(PackageInstaller.EXTRA_STATUS,status);
    }

    private void assertClosed(WearUpdateDialog view) {
        assertFalse(view.isShowing());
        assertFalse(awake(view.getWindow()));
        assertFalse(awake(app.getWindow()));
        assertFalse(app.isFinishing());
    }
}
