package at.foama.wien;

import android.os.Handler;
import android.provider.Settings;
import android.view.Window;
import android.view.WindowManager;

/** Holds and dims only the visible departure detail window. */
final class DetailDisplay {
    static final long DIM_DELAY_MS = 15_000;
    private static final float DIM_BRIGHTNESS_CAP = .10f;

    private final Handler handler;
    private final Runnable dimAfterIdle = this::dim;
    private Window window;
    private float originalBrightness;
    private boolean dimmed;

    DetailDisplay(Handler handler) {
        this.handler = handler;
    }

    void show(Window next) {
        if (window == next) return;
        handler.removeCallbacks(dimAfterIdle);
        if (window != null) {
            restoreBrightness();
            window.getDecorView().setKeepScreenOn(false);
        }
        window = next;
        if (window != null) {
            window.getDecorView().setKeepScreenOn(true);
            handler.postDelayed(dimAfterIdle, DIM_DELAY_MS);
        }
    }

    boolean wake() {
        if (window == null) return false;
        boolean wasDimmed = dimmed;
        restoreBrightness();
        handler.removeCallbacks(dimAfterIdle);
        handler.postDelayed(dimAfterIdle, DIM_DELAY_MS);
        return wasDimmed;
    }

    private void dim() {
        if (window == null) return;
        WindowManager.LayoutParams attributes = window.getAttributes();
        originalBrightness = attributes.screenBrightness;
        float currentBrightness = originalBrightness;
        if (currentBrightness < 0f) {
            currentBrightness = Settings.System.getInt(window.getContext().getContentResolver(),
                Settings.System.SCREEN_BRIGHTNESS, 128) / 255f;
        }
        attributes.screenBrightness = Math.max(.01f, Math.min(DIM_BRIGHTNESS_CAP, currentBrightness * .25f));
        window.setAttributes(attributes);
        dimmed = true;
    }

    private void restoreBrightness() {
        if (!dimmed) return;
        WindowManager.LayoutParams attributes = window.getAttributes();
        attributes.screenBrightness = originalBrightness;
        window.setAttributes(attributes);
        dimmed = false;
    }
}
