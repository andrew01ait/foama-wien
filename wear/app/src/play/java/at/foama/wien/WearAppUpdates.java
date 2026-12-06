package at.foama.wien;

import android.os.Handler;
import android.widget.LinearLayout;
import java.util.concurrent.ExecutorService;

/** The Play distribution delegates app updates to the Play Store. */
final class WearAppUpdates {
    private final MainActivity app;

    WearAppUpdates(MainActivity app,Handler handler,ExecutorService network){this.app=app;}

    void initialize(){}
    void destroy(){}
    void resumeUpdateAfterPermission(){}
    void pause(){}
    void cancelForExternalNavigation(){}
    void cancelUpdate(){}
    void setUpdateAwake(boolean awake){}
    boolean downloading(){return false;}
    boolean cancelDialog(){return false;}

    void render(LinearLayout content){
        app.centered(content,"App-Updates kommen über Google Play.",12,MainActivity.MUTED,false);
        app.space(content,9);
    }
}
