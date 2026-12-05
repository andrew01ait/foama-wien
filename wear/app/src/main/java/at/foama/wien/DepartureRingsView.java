package at.foama.wien;

import android.content.Context;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.RectF;
import android.view.View;

/** The nearest departure is at the centre of the 30-minute scale. */
final class DepartureRingsView extends View {
    static final int SCALE_MINUTES = 30;
    static final int[] COLORS = {0xff73e0b7,0xff8ecbfa,0xfff1c671};
    private final Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final RectF bounds = new RectF();
    private int[] minutes;

    DepartureRingsView(Context context,int[] minutes) {
        super(context);
        setMinutes(minutes);
        paint.setStyle(Paint.Style.STROKE);
        paint.setStrokeCap(Paint.Cap.ROUND);
        setImportantForAccessibility(IMPORTANT_FOR_ACCESSIBILITY_NO);
    }

    static float sweep(int minutes) {
        return 360f*Math.min(SCALE_MINUTES,Math.max(0,minutes))/SCALE_MINUTES;
    }

    void setMinutes(int[] minutes) {
        if(java.util.Arrays.equals(this.minutes,minutes))return;
        this.minutes=minutes.clone();
        invalidate();
    }

    static float ringRadius(float outer, float gap, int count, int index) {
        return outer-gap*(count-1-index);
    }

    @Override protected void onDraw(Canvas canvas) {
        super.onDraw(canvas);
        float density = getResources().getDisplayMetrics().density;
        float x=getWidth()/2f, y=getHeight()/2f, outer=Math.min(x,y)-6*density;
        paint.setStrokeWidth(8*density);
        int count=Math.min(minutes.length,COLORS.length);
        for (int i=count-1;i>=0;i--) {
            float radius=ringRadius(outer,10*density,count,i);
            if (radius<=0) break;
            bounds.set(x-radius,y-radius,x+radius,y+radius);
            paint.setColor(Color.argb(58,Color.red(COLORS[i]),Color.green(COLORS[i]),Color.blue(COLORS[i])));
            canvas.drawCircle(x,y,radius,paint);
            paint.setColor(COLORS[i]);
            float angle = sweep(minutes[i]);
            if (angle == 0) canvas.drawLine(x,y-radius,x+.5f,y-radius,paint);
            else if (angle == 360) canvas.drawCircle(x,y,radius,paint);
            else canvas.drawArc(bounds,-90,angle,false,paint);
        }
    }
}
