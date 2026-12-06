package at.foama.wien;

import android.content.ActivityNotFoundException;
import android.content.pm.PackageInstaller;
import android.os.Handler;
import android.os.SystemClock;
import android.view.View;
import android.view.Window;
import android.view.WindowManager;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Future;

import static at.foama.wien.MainActivity.AMBER;
import static at.foama.wien.MainActivity.MUTED;
import static at.foama.wien.MainActivity.WHITE;

/** The direct-download distribution's update UI and installer lifecycle. */
final class WearAppUpdates {
    private final MainActivity app;
    private final Handler handler;
    private final ExecutorService network;
    private Future<?> updateRequest;
    private RequestScope updateScope;
    RequestScope.ConnectionFactory updateConnectionFactory;
    private boolean updating,updateDownloading,updateHandedToInstaller;
    private WearUpdateDialog updateDialog;
    private Updater.UpdateInfo permissionUpdate;
    private long installPermissionOpened;
    private String updateMessage="",updateDetail="";
    private boolean updateError;
    static final long UPDATE_TIMEOUT_MS=5*60*1000L;
    private final Updater.InstallStatus installStatus=this::onInstallStatus;
    private final Runnable updateTimeout=()->{
        if(updateDownloading) finishUpdate("Update dauert zu lange.","Du kannst es erneut versuchen.",true);
        else if(updateDialog!=null) cancelUpdate();
    };

    WearAppUpdates(MainActivity app,Handler handler,ExecutorService network){
        this.app=app;this.handler=handler;this.network=network;
    }

    void initialize(){Updater.clearDownloadCache(app);Updater.observeInstallStatus(installStatus);}
    void destroy(){Updater.removeInstallObserver(installStatus);}
    boolean downloading(){return updateDownloading;}
    boolean cancelDialog(){
        if(updateDialog==null)return false;
        cancelUpdate();return true;
    }
    void pause(){
        if(updating||updateDialog!=null)finishUpdate("Update angehalten.","",false);
    }

    void render(LinearLayout content){
        if(!updateMessage.isEmpty()){
            TextView result=app.centered(content,updateMessage,13,updateError?AMBER:WHITE,true);
            result.setAccessibilityLiveRegion(View.ACCESSIBILITY_LIVE_REGION_POLITE);
            if(!updateDetail.isEmpty()){app.space(content,3);app.centered(content,updateDetail,12,MUTED,false);}
            app.space(content,9);
        }
        Button check=app.button(updating?"Prüfe Updates …":updateError?"Erneut versuchen":"Auf Update prüfen","primary");
        check.setEnabled(!updating);check.setOnClickListener(v->checkUpdate());
        content.addView(check,new LinearLayout.LayoutParams(-1,-2));app.space(content,7);
    }

    private RequestScope newUpdateScope(){
        if(updateScope!=null)updateScope.cancel();
        updateScope=updateConnectionFactory==null?new RequestScope():new RequestScope(updateConnectionFactory);
        return updateScope;
    }

    private boolean updateValid(RequestScope scope){
        return (app.active||updateDownloading)&&app.onUpdatePage()&&updateScope==scope&&!scope.isCancelled();
    }

    void setUpdateAwake(boolean awake){
        for(Window window:new Window[]{app.getWindow(),updateDialog==null?null:updateDialog.getWindow()})if(window!=null){
            if(awake)window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            else window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        }
    }

    private void resetUpdateTimeout(){
        handler.removeCallbacks(updateTimeout);
        handler.postDelayed(updateTimeout,UPDATE_TIMEOUT_MS);
    }

    void checkUpdate(){
        if(!app.active||!app.onUpdatePage()||updating||updateDialog!=null||permissionUpdate!=null)return;
        if(updateHandedToInstaller&&Updater.installPending(app))return;
        updateHandedToInstaller=false;
        RequestScope scope=newUpdateScope();
        updating=true;updateMessage="";updateDetail="";updateError=false;app.refreshMore();
        updateRequest=network.submit(()->{
            try{
                Updater.UpdateInfo update=Updater.check(app,scope);
                handler.post(()->{
                    if(!updateValid(scope))return;
                    if(update==null)finishUpdate("Auf dem neuesten Stand","",false);
                    else showUpdateOffer(update,scope);
                });
            }catch(Exception e){
                handler.post(()->{
                    if(updateValid(scope))finishUpdate("Update-Suche fehlgeschlagen","Prüfe die Verbindung deiner Uhr.",true);
                });
            }
        });
    }

    private void showUpdateOffer(Updater.UpdateInfo update,RequestScope scope){
        updating=false;app.refreshMore();
        WearUpdateDialog dialog=new WearUpdateDialog(app);
        updateDialog=dialog;
        dialog.offer(update,()->startUpdateDownload(update,scope),this::cancelUpdate);
        dialog.setOnDismissListener(d->{if(updateDialog==dialog)cancelUpdate();});
        dialog.show();setUpdateAwake(true);resetUpdateTimeout();
    }

    private void showInstallPermission(Updater.UpdateInfo update,boolean returned){
        updateDialog.permission(returned,()->openInstallPermission(update),this::cancelUpdate);
        resetUpdateTimeout();
    }

    private void openInstallPermission(Updater.UpdateInfo update){
        if(!app.active||!app.onUpdatePage()||updateDialog==null)return;
        finishUpdate("","",false);
        permissionUpdate=update;
        installPermissionOpened=SystemClock.elapsedRealtime();
        try{Updater.requestInstallPermission(app);}
        catch(ActivityNotFoundException|SecurityException e){
            permissionUpdate=null;
            finishUpdate("Android-Freigabe nicht erreichbar","Öffne die Installationsfreigabe in den Einstellungen der Uhr.",true);
        }
    }

    void resumeUpdateAfterPermission(){
        Updater.UpdateInfo update=permissionUpdate;
        permissionUpdate=null;
        if(update==null||!app.onUpdatePage())return;
        RequestScope scope=newUpdateScope();
        showUpdateOffer(update,scope);
        if(!app.getPackageManager().canRequestPackageInstalls())showInstallPermission(update,true);
        else if(SystemClock.elapsedRealtime()-installPermissionOpened<UPDATE_TIMEOUT_MS)startUpdateDownload(update,scope);
    }

    void cancelForExternalNavigation(){
        permissionUpdate=null;
        cancelUpdate();
    }

    void cancelUpdate(){
        if(updating||updateDialog!=null){
            finishUpdate(updateDownloading?"Download abgebrochen.":"","",false);
        }
    }

    private void finishUpdate(String title,String detail,boolean error){
        if(updateScope!=null)updateScope.cancel();
        if(updateRequest!=null)updateRequest.cancel(true);
        updateScope=null;updateRequest=null;updating=false;updateDownloading=false;
        if(!updateHandedToInstaller)Updater.stopObservingInstallSession();
        handler.removeCallbacks(updateTimeout);
        setUpdateAwake(false);
        WearUpdateDialog dialog=updateDialog;
        updateDialog=null;
        if(dialog!=null)dialog.dismiss();
        Updater.clearDownloadCache(app);
        updateMessage=title;updateDetail=detail;updateError=error;
        if(app.active&&app.onUpdatePage())app.refreshMore();
    }

    private void startUpdateDownload(Updater.UpdateInfo update,RequestScope scope){
        if(!app.active||!updateValid(scope)||updating)return;
        if(!app.getPackageManager().canRequestPackageInstalls()){
            showInstallPermission(update,false);
            return;
        }
        updating=true;updateDownloading=true;
        WearUpdateDialog dialog=updateDialog;
        dialog.download(update,this::cancelUpdate);
        resetUpdateTimeout();
        updateRequest=network.submit(()->{
            try{
                Updater.download(app,update,new Updater.Callback(){
                    public void onProgress(long bytes,long total){
                        handler.post(()->{if(updateValid(scope))dialog.progress(bytes,total);});
                    }
                    public void onVerifying(){
                        handler.post(()->{if(updateValid(scope))dialog.verifying();});
                    }
                    public void onApk(java.io.File file){
                        handler.post(()->{if(updateValid(scope))prepareUpdateInstall(file,scope);});
                    }
                },scope);
            }catch(Exception e){
                handler.post(()->{
                    if(updateValid(scope))finishUpdate("Update fehlgeschlagen","Download oder Paketprüfung fehlgeschlagen.",true);
                });
            }
        });
    }

    private void prepareUpdateInstall(java.io.File file,RequestScope scope){
        if(!app.getPackageManager().canRequestPackageInstalls()){
            finishUpdate("Installationsfreigabe fehlt","Erlaube die Installation in Android.",true);
            return;
        }
        updateDialog.preparing();
        updateRequest=network.submit(()->{
            try{
                Updater.requestInstall(app,file,scope);
                handler.post(()->{if(updateValid(scope))showInstallHandoff();});
            }catch(Exception e){
                handler.post(()->{
                    if(updateValid(scope))finishUpdate("Installation fehlgeschlagen","Du kannst es erneut versuchen.",true);
                });
            }
        });
    }

    private void showInstallHandoff(){
        if(updateHandedToInstaller)return;
        updateHandedToInstaller=true;
        finishUpdate("In Android bestätigen","Nach der Installation kannst du foama-wien wieder öffnen.",false);
    }

    private void onInstallStatus(int result){
        if(result==PackageInstaller.STATUS_PENDING_USER_ACTION){
            showInstallHandoff();
            return;
        }
        updateHandedToInstaller=false;
        if(result==PackageInstaller.STATUS_SUCCESS)
            finishUpdate("Update installiert","",false);
        else if(result==PackageInstaller.STATUS_FAILURE_ABORTED)
            finishUpdate("Installation abgebrochen","",false);
        else finishUpdate("Installation fehlgeschlagen","Du kannst es erneut versuchen.",true);
    }
}
