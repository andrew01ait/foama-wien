package at.foama.wien;

import android.app.Dialog;
import android.graphics.Typeface;
import android.graphics.drawable.ColorDrawable;
import android.text.SpannableStringBuilder;
import android.text.Spanned;
import android.text.TextUtils;
import android.text.style.ForegroundColorSpan;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.KeyEvent;
import android.view.MotionEvent;
import android.view.View;
import android.view.ViewGroup;
import android.view.Window;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;
import java.util.List;

/** A focused view of the same departures as the ring card beneath it. */
final class DepartureRingDialog extends Dialog {
    private final DetailDisplay detailDisplay;
    private final FrameLayout frame;
    private final DepartureRingsView dial;
    private final TextView countdown, destination;
    private final TextView[] legend = new TextView[DepartureRingsView.COLORS.length];
    private String displayed;
    private boolean wakingTouch;

    DepartureRingDialog(MainActivity activity, DetailDisplay detailDisplay) {
        super(activity, android.R.style.Theme_Material_NoActionBar_Fullscreen);
        this.detailDisplay=detailDisplay;
        Window window=getWindow();
        window.setBackgroundDrawable(new ColorDrawable(MainActivity.BG));
        frame=new FrameLayout(activity);
        frame.setTag("departure-rings-fullscreen");
        frame.setBackgroundColor(MainActivity.BG);
        frame.setPadding(dp(5),dp(5),dp(5),dp(5));
        dial=new DepartureRingsView(activity,new int[0]);
        frame.addView(dial,new FrameLayout.LayoutParams(-1,-1));

        LinearLayout words=new LinearLayout(activity);
        words.setOrientation(LinearLayout.VERTICAL);
        words.setGravity(Gravity.CENTER);
        countdown=label(46,MainActivity.WHITE,true);
        destination=label(14,MainActivity.WHITE,true);
        int width=Math.min(activity.getResources().getDisplayMetrics().widthPixels,
            activity.getResources().getDisplayMetrics().heightPixels);
        FrameLayout.LayoutParams centre=new FrameLayout.LayoutParams(Math.round(width*.62f),-2,Gravity.CENTER);
        frame.addView(words,centre);
        words.addView(countdown,new LinearLayout.LayoutParams(-1,dp(56)));
        words.addView(destination,new LinearLayout.LayoutParams(-1,-2));
        for (int i=0;i<legend.length;i++) {
            TextView row=label(11,MainActivity.MUTED,true);
            row.setTag("ring-fullscreen-source-"+i);
            row.setSingleLine(true);
            row.setHorizontallyScrolling(false);
            row.setAutoSizeTextTypeUniformWithConfiguration(9,11,1,TypedValue.COMPLEX_UNIT_SP);
            LinearLayout.LayoutParams labels=new LinearLayout.LayoutParams(-1,-2);
            labels.topMargin=dp(i==0?5:1);
            words.addView(row,labels);
            legend[i]=row;
        }
        words.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS);

        frame.setOnClickListener(view -> dismiss());
        frame.setFocusable(true);
        setContentView(frame);
        setCanceledOnTouchOutside(false);
        window.setLayout(ViewGroup.LayoutParams.MATCH_PARENT,ViewGroup.LayoutParams.MATCH_PARENT);
    }

    @Override public void show() {
        super.show();
        getWindow().setLayout(ViewGroup.LayoutParams.MATCH_PARENT,ViewGroup.LayoutParams.MATCH_PARENT);
    }

    @Override public boolean dispatchTouchEvent(MotionEvent event) {
        int action=event.getActionMasked();
        if (action==MotionEvent.ACTION_DOWN) wakingTouch=detailDisplay.wake();
        if (!wakingTouch) return super.dispatchTouchEvent(event);
        if (action==MotionEvent.ACTION_UP||action==MotionEvent.ACTION_CANCEL) wakingTouch=false;
        return true;
    }

    @Override public boolean dispatchKeyEvent(KeyEvent event) {
        if (event.getAction()==KeyEvent.ACTION_DOWN&&event.getKeyCode()!=KeyEvent.KEYCODE_BACK) detailDisplay.wake();
        return super.dispatchKeyEvent(event);
    }

    @Override public boolean dispatchGenericMotionEvent(MotionEvent event) {
        if (event.getActionMasked()==MotionEvent.ACTION_SCROLL) detailDisplay.wake();
        return super.dispatchGenericMotionEvent(event);
    }

    void update(List<Repo.Departure> rows, Repo repo) {
        int[] minutes=rows.stream().mapToInt(repo::countdown).toArray();
        String[] qualities=new String[rows.size()];
        StringBuilder signature=new StringBuilder();
        for(int i=0;i<rows.size();i++){
            Repo.Departure row=rows.get(i);
            qualities[i]=MainActivity.ringQuality(repo.quality(row));
            signature.append(row.route).append('\n').append(row.towards).append('\n')
                .append(minutes[i]).append('\n').append(qualities[i]).append('\n');
        }
        String next=signature.toString();
        if(next.equals(displayed))return;
        displayed=next;
        dial.setMinutes(minutes);
        Repo.Departure first=rows.isEmpty()?null:rows.get(0);
        countdown.setText(first==null?"—":minutes[0]+"′");
        destination.setText(first==null?"Keine kommende Abfahrt":first.route+" · "+first.towards);
        StringBuilder description=new StringBuilder("Abfahrtsringe");
        for (int i=0;i<legend.length;i++) {
            TextView label=legend[i];
            if(i>=rows.size()){label.setVisibility(View.GONE);continue;}
            Repo.Departure row=rows.get(i);
            String quality=qualities[i];
            description.append(". Linie ").append(row.route).append(" Richtung ").append(row.towards)
                .append(" in ").append(minutes[i]).append(" Minuten, ").append(quality);
            SpannableStringBuilder details=new SpannableStringBuilder();
            if (rows.size()>1) {
                details.append(row.route).append(" ").append(String.valueOf(minutes[i])).append("′");
                details.setSpan(new ForegroundColorSpan(DepartureRingsView.COLORS[i]),0,details.length(),
                    Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
                details.append(" · ");
            }
            int source=details.length();
            details.append(quality);
            details.setSpan(new ForegroundColorSpan(quality.equals("Live")?MainActivity.MINT:MainActivity.MUTED),
                source,details.length(),Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
            label.setText(details);
            label.setVisibility(View.VISIBLE);
        }
        frame.setContentDescription(description.append(". Vollbild schließen").toString());
    }

    private TextView label(int size,int color,boolean bold) {
        TextView label=new TextView(getContext());
        label.setTextSize(size);
        label.setTextColor(color);
        if (bold) label.setTypeface(Typeface.DEFAULT,Typeface.BOLD);
        label.setGravity(Gravity.CENTER);
        label.setIncludeFontPadding(false);
        label.setMaxLines(size==46?1:2);
        label.setEllipsize(TextUtils.TruncateAt.END);
        if (size==46) label.setAutoSizeTextTypeUniformWithConfiguration(26,46,1,TypedValue.COMPLEX_UNIT_SP);
        return label;
    }

    private int dp(float value) {
        return Math.round(value*getContext().getResources().getDisplayMetrics().density);
    }
}
