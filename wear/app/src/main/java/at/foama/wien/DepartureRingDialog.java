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
import android.view.View;
import android.view.ViewGroup;
import android.view.Window;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;
import java.util.List;

/** A focused view of the same departures as the ring card beneath it. */
final class DepartureRingDialog extends Dialog {
    private final FrameLayout frame;
    private final DepartureRingsView dial;
    private final TextView countdown, destination, legend;

    DepartureRingDialog(MainActivity activity) {
        super(activity, android.R.style.Theme_Material_NoActionBar_Fullscreen);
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
        legend=label(12,MainActivity.MUTED,false);
        int width=Math.min(activity.getResources().getDisplayMetrics().widthPixels,
            activity.getResources().getDisplayMetrics().heightPixels);
        FrameLayout.LayoutParams centre=new FrameLayout.LayoutParams(Math.round(width*.57f),-2,Gravity.CENTER);
        frame.addView(words,centre);
        words.addView(countdown,new LinearLayout.LayoutParams(-1,dp(65)));
        words.addView(destination,new LinearLayout.LayoutParams(-1,-2));
        LinearLayout.LayoutParams labels=new LinearLayout.LayoutParams(-1,-2);
        labels.topMargin=dp(7);
        words.addView(legend,labels);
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

    void update(List<Repo.Departure> rows, Repo repo) {
        int[] minutes=rows.stream().mapToInt(repo::countdown).toArray();
        dial.setMinutes(minutes);
        Repo.Departure first=rows.isEmpty()?null:rows.get(0);
        countdown.setText(first==null?"—":minutes[0]+"′");
        destination.setText(first==null?"Keine kommende Abfahrt":first.route+" · "+first.towards);
        SpannableStringBuilder details=new SpannableStringBuilder();
        StringBuilder description=new StringBuilder("Abfahrtsringe");
        for (int i=0;i<rows.size();i++) {
            Repo.Departure row=rows.get(i);
            description.append(". Linie ").append(row.route).append(" Richtung ").append(row.towards)
                .append(" in ").append(minutes[i]).append(" Minuten");
            if (rows.size()==1) continue;
            if (i>0) details.append("  ");
            int start=details.length();
            details.append(row.route).append(" ").append(String.valueOf(minutes[i])).append("′");
            details.setSpan(new ForegroundColorSpan(DepartureRingsView.COLORS[i]),start,details.length(),
                Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
        }
        legend.setText(details);
        legend.setVisibility(details.length()==0?View.GONE:View.VISIBLE);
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
