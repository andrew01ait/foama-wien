package at.foama.wien;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInstaller;
import android.widget.Toast;

/** Android PackageInstaller result. Installation may require explicit user confirmation. */
public final class UpdateReceiver extends BroadcastReceiver {
    @Override public void onReceive(Context context,Intent result){
        if(!result.hasExtra(PackageInstaller.EXTRA_STATUS))return;
        int status=result.getIntExtra(PackageInstaller.EXTRA_STATUS,PackageInstaller.STATUS_FAILURE);
        int session=result.getIntExtra(PackageInstaller.EXTRA_SESSION_ID,-1);
        if(status==PackageInstaller.STATUS_PENDING_USER_ACTION){
            Intent confirm=result.getParcelableExtra(Intent.EXTRA_INTENT);
            if(confirm!=null&&Updater.reportInstallStatus(session,status)){
                try{
                    confirm.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);context.startActivity(confirm);
                    return;
                }catch(RuntimeException ignored){}
            }
            if(session>=0)try{context.getPackageManager().getPackageInstaller().abandonSession(session);}
            catch(RuntimeException ignored){}
            status=PackageInstaller.STATUS_FAILURE;
        }
        if(!Updater.reportInstallStatus(session,status)&&status==PackageInstaller.STATUS_SUCCESS)
            Toast.makeText(context,"foama-wien wurde aktualisiert",Toast.LENGTH_LONG).show();
    }
}
