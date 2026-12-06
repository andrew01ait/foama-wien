package at.foama.wien;

import android.app.Dialog;
import android.content.Context;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.drawable.ColorDrawable;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.view.WindowManager;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import java.util.Locale;

/** A scrollable, round-display layout shared by the steps before Android takes over. */
final class WearUpdateDialog extends Dialog {
    private final MainActivity activity;
    private final ScrollView scroll;
    private final LinearLayout content;
    private TextView heading, percent, detail;
    private ProgressArc arc;

    WearUpdateDialog(MainActivity activity) {
        super(activity, android.R.style.Theme_Material_NoActionBar_Fullscreen);
        this.activity = activity;
        scroll = new ScrollView(activity);
        scroll.setBackgroundColor(MainActivity.BG);
        scroll.setFillViewport(true);
        scroll.setFocusableInTouchMode(true);
        scroll.setVerticalScrollBarEnabled(false);
        content = new LinearLayout(activity);
        content.setOrientation(LinearLayout.VERTICAL);
        content.setGravity(Gravity.CENTER_HORIZONTAL);
        WatchLayout layout = WatchLayout.of(activity.getResources());
        int inset = activity.dp(Math.round(layout.width * .14f));
        content.setPadding(0, inset, 0, inset);
        int width = activity.dp(Math.min(220, Math.round(layout.width * .79f)));
        scroll.addView(content, new FrameLayout.LayoutParams(width, -2, Gravity.TOP | Gravity.CENTER_HORIZONTAL));
        setContentView(scroll);
        setCanceledOnTouchOutside(false);
        getWindow().setBackgroundDrawable(new ColorDrawable(MainActivity.BG));
    }

    @Override protected void onStart() {
        super.onStart();
        getWindow().setLayout(WindowManager.LayoutParams.MATCH_PARENT, WindowManager.LayoutParams.MATCH_PARENT);
    }

    void offer(Updater.UpdateInfo update, Runnable install, Runnable postpone) {
        begin("Update verfügbar");
        label(content, update.version, 32, MainActivity.MINT, true);
        space(content, 4);
        label(content, "Von " + BuildConfig.VERSION_NAME + " · " + megabytes(update.bytes), 12, MainActivity.MUTED, false);
        space(content, 9);
        action("Aktualisieren", "primary", install);
        if (!update.notes.isEmpty()) {
            LinearLayout notes = new LinearLayout(activity);
            notes.setOrientation(LinearLayout.VERTICAL);
            notes.setPadding(activity.dp(8), 0, activity.dp(8), 0);
            notes.setVisibility(View.GONE);
            Button toggle = activity.button("Was ist neu?", "quiet");
            content.addView(toggle, new LinearLayout.LayoutParams(-1, -2));
            for (String note : update.notes) {
                TextView line = activity.text("•  " + note, 12, MainActivity.WHITE, false);
                notes.addView(line, new LinearLayout.LayoutParams(-1, -2));
                space(notes, 7);
            }
            content.addView(notes, new LinearLayout.LayoutParams(-1, -2));
            toggle.setOnClickListener(view -> {
                boolean expanded = notes.getVisibility() != View.VISIBLE;
                notes.setVisibility(expanded ? View.VISIBLE : View.GONE);
                toggle.setText(expanded ? "Weniger anzeigen" : "Was ist neu?");
                if (expanded) scroll.post(() -> scroll.smoothScrollTo(0, notes.getTop() - activity.dp(30)));
            });
        }
        action("Später", "quiet", postpone);
    }

    void permission(boolean returned, Runnable open, Runnable postpone) {
        begin(returned ? "Freigabe fehlt" : "Installation erlauben");
        label(content, "Erlaube in Android Installationen aus foama-wien. Kehre danach hierher zurück.", 13, MainActivity.WHITE, false);
        space(content, 10);
        action("Android öffnen", "primary", open);
        action("Später", "quiet", postpone);
    }

    void download(Updater.UpdateInfo update, Runnable cancel) {
        begin("Download läuft");
        FrameLayout gauge = new FrameLayout(activity);
        arc = new ProgressArc(activity);
        percent = activity.text("", 24, MainActivity.WHITE, true);
        percent.setGravity(Gravity.CENTER);
        percent.setSingleLine(true);
        percent.setHorizontallyScrolling(false);
        percent.setPadding(activity.dp(8), 0, activity.dp(8), 0);
        percent.setAutoSizeTextTypeUniformWithConfiguration(14, 24, 1, TypedValue.COMPLEX_UNIT_SP);
        gauge.addView(arc, new FrameLayout.LayoutParams(-1, -1));
        gauge.addView(percent, new FrameLayout.LayoutParams(-1, -1));
        content.addView(gauge, new LinearLayout.LayoutParams(activity.dp(72), activity.dp(72)));
        space(content, 5);
        detail = label(content, "", 12, MainActivity.MUTED, false);
        progress(0, update.bytes);
        space(content, 7);
        action("Abbrechen", "quiet", cancel);
    }

    void progress(long received, long total) {
        int value = (int) (received * 100 / total);
        arc.value = value;
        arc.invalidate();
        percent.setText(value + " %");
        detail.setText(megabytes(received) + " von " + megabytes(total));
    }

    void verifying() {
        heading.setText("Update wird geprüft");
        detail.setText("Version und Signatur");
    }

    void preparing() {
        heading.setText("Bereit für Android");
        percent.setText("✓");
        percent.setContentDescription("Paketprüfung abgeschlossen");
        detail.setText("Installation bestätigen");
    }

    private void begin(String title) {
        content.removeAllViews();
        scroll.scrollTo(0, 0);
        scroll.requestFocus();
        heading = label(content, title, 13, MainActivity.WHITE, true);
        heading.setAccessibilityHeading(true);
        heading.setAccessibilityLiveRegion(View.ACCESSIBILITY_LIVE_REGION_POLITE);
        space(content, 5);
    }

    private TextView label(LinearLayout parent, String value, int size, int color, boolean bold) {
        TextView label = activity.text(value, size, color, bold);
        label.setGravity(Gravity.CENTER);
        parent.addView(label, new LinearLayout.LayoutParams(-1, -2));
        return label;
    }

    private Button action(String title, String style, Runnable onClick) {
        Button button = activity.button(title, style);
        button.setTextSize(style.equals("primary") ? 14 : 12);
        button.setOnClickListener(view -> onClick.run());
        content.addView(button, new LinearLayout.LayoutParams(-1, -2));
        return button;
    }

    private void space(LinearLayout parent, int height) {
        parent.addView(new View(activity), new LinearLayout.LayoutParams(1, activity.dp(height)));
    }

    private static String megabytes(long size) {
        return String.format(Locale.GERMANY, "%.1f\u00a0MB", size / 1_000_000.0);
    }

    private static final class ProgressArc extends View {
        private final Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
        private int value;

        ProgressArc(Context context) {
            super(context);
            setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO);
            paint.setStyle(Paint.Style.STROKE);
            paint.setStrokeCap(Paint.Cap.ROUND);
            paint.setStrokeWidth(5 * getResources().getDisplayMetrics().density);
        }

        @Override protected void onDraw(Canvas canvas) {
            float padding = paint.getStrokeWidth();
            paint.setColor(MainActivity.BORDER);
            canvas.drawOval(padding, padding, getWidth() - padding, getHeight() - padding, paint);
            if (value > 0) {
                paint.setColor(MainActivity.MINT);
                canvas.drawArc(padding, padding, getWidth() - padding, getHeight() - padding,
                    -90, value * 3.6f, false, paint);
            }
        }
    }
}
