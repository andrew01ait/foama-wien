package at.foama.wien;

import android.content.Context;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.RectF;
import android.view.View;

/** The same 30-minute scale applies to every ring, from outermost to innermost. */
final class DepartureRingsView extends View {
    static final int SCALE_MINUTES = 30;
    static final int[] COLORS = {0xff73e0b7,0xff8ecbfa,0xfff1c671};
    private final Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final RectF bounds = new RectF();
    private final int[] minutes;

    DepartureRingsView(Context context,int[] minutes) {
        super(context);
        this.minutes=minutes.clone();
        paint.setStyle(Paint.Style.STROKE);
        paint.setStrokeCap(Paint.Cap.ROUND);
        setImportantForAccessibility(IMPORTANT_FOR_ACCESSIBILITY_NO);
    }

    static float sweep(int minutes) {
        return 360f*Math.min(SCALE_MINUTES,Math.max(0,minutes))/SCALE_MINUTES;
    }

    @Override protected void onDraw(Canvas canvas) {
        super.onDraw(canvas);
        float density = getResources().getDisplayMetrics().density;
        float x=getWidth()/2f, y=getHeight()/2f, radius=Math.min(x,y)-6*density;
        paint.setStrokeWidth(6*density);
        for (int i=0;i<Math.min(minutes.length,COLORS.length);i++,radius-=10*density) {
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
