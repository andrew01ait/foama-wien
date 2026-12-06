package at.foama.wien;

import android.view.View;
import android.view.ViewGroup;
import android.widget.TextView;
import org.junit.Test;
import org.junit.runner.RunWith;
import org.robolectric.Robolectric;
import org.robolectric.RobolectricTestRunner;
import org.robolectric.android.controller.ActivityController;
import org.robolectric.annotation.Config;

import static org.junit.Assert.*;

@RunWith(RobolectricTestRunner.class)
@Config(sdk=35, qualifiers="w227dp-h227dp-round-xhdpi")
public class PlayUpdatesTest {
    @Test public void appSettingsDirectPlayUsersToGooglePlay() {
        ActivityController<MainActivity> controller = Robolectric.buildActivity(MainActivity.class).create().start();
        try {
            MainActivity app = controller.get();
            assertTrue(BuildConfig.PLAY_DISTRIBUTION);
            assertTrue(WatchTestEnvironment.settingsEntry(app).performClick());
            View root = app.getWindow().getDecorView();
            View entry = find(root, "App & Updates");
            assertNotNull(entry);
            while (!entry.isClickable() && entry.getParent() instanceof View) entry = (View) entry.getParent();
            assertTrue(entry.performClick());
            assertNotNull(find(root, "App-Updates kommen über Google Play."));
            assertNull(find(root, "Auf Update prüfen"));
        } finally {
            controller.stop().destroy();
        }
    }

    private View find(View view, String text) {
        if (view instanceof TextView && text.contentEquals(((TextView) view).getText())) return view;
        if (view instanceof ViewGroup) {
            ViewGroup group = (ViewGroup) view;
            for (int i = 0; i < group.getChildCount(); i++) {
                View match = find(group.getChildAt(i), text);
                if (match != null) return match;
            }
        }
        return null;
    }
}
