package at.foama.wien;

import android.Manifest;
import android.app.*;
import android.os.*;
import android.content.*;
import android.content.pm.PackageInstaller;
import android.content.pm.PackageManager;
import android.content.res.ColorStateList;
import android.graphics.Color;
import android.graphics.drawable.GradientDrawable;
import android.graphics.drawable.InsetDrawable;
import android.graphics.drawable.RippleDrawable;
import android.graphics.drawable.StateListDrawable;
import android.location.*;
import android.provider.Settings;
import android.text.TextUtils;
import android.view.*;
import android.widget.*;
import java.util.*;
import java.util.concurrent.*;
import org.json.*;

/** Glanceable standalone Wear app. No background service, location or refresh polling. */
public final class MainActivity extends Activity {
    static final int BG=Color.BLACK,CARD=0xff111c25,BORDER=0xff253746,MINT=0xff73e0b7,MUTED=0xff9bb0bd,WHITE=Color.WHITE,AMBER=0xffffcb76;
    Repo repo;
    WatchPush push;
    TransferManager transfer;TransferManager.Preview transferPreview;
    private RequestScope transferRequests;RequestScope.ConnectionFactory transferConnectionFactory;private Future<?> transferRequest;private boolean transferBusy;
    private String importedFavoriteView="";
    private String transferMessage="";private android.graphics.Bitmap transferQr;
    private final Runnable transferTicker=new Runnable(){public void run(){pollTransfer();}};
    private long transferDeadlineElapsed;
    private final Runnable transferTimeout=new Runnable(){public void run(){if(active&&screen.equals("transfer")&&transfer!=null&&!transfer.closed)finishTransfer("Code abgelaufen. Zurück und neuen Code öffnen.");}};

    private final Handler handler=new Handler(Looper.getMainLooper());
    private final DetailDisplay detailDisplay=new DetailDisplay(handler);
    private final ExecutorService network=Executors.newSingleThreadExecutor();
    private final ExecutorService timetableNetwork=Executors.newSingleThreadExecutor();
    private final ExecutorService railNetwork=Executors.newSingleThreadExecutor();
    private RequestScope railScope;
    private Future<?> railRequest;
    private RailBoards.Query railQuery;
    private RequestScope timetableScope;private Future<?> timetableRequest;private boolean timetableManual;
    private RequestScope requests=new RequestScope();
    private Future<?> departureRequest,updateRequest;
    private RequestScope updateScope,fileScope;RequestScope.ConnectionFactory updateConnectionFactory;
    private Future<?> fileRequest;private volatile java.io.InputStream fileStream;
    private android.net.Uri pendingFile;private TransferManager.Preview filePreview;private String fileMessage="",fileParent="routes",transferParentSection="";
    static final int IMPORT_FILE=42;
    private boolean resumed,updating,updateDownloading,updateHandedToInstaller;
    private WearUpdateDialog updateDialog;
    private Updater.UpdateInfo permissionUpdate;
    private long installPermissionOpened;
    private String updateMessage="",updateDetail="";
    private boolean updateError;
    static final long UPDATE_TIMEOUT_MS=5*60*1000L;
    WatchPowerSaver powerSaver;private boolean batteryRegistered;private long lastLocationAttempt=-1,lastDepartureAttempt=-1;private String batteryMessage="";
    private final BroadcastReceiver batteryReceiver=new BroadcastReceiver(){public void onReceive(Context context,Intent intent){if(active)readBattery(intent);}};
    private final Updater.InstallStatus installStatus=this::onInstallStatus;
    private final Runnable updateTimeout=()->{
        if(updateDownloading) finishUpdate("Update dauert zu lange.", "Du kannst es erneut versuchen.", true);
        else if(updateDialog!=null) cancelUpdate();
    };
    private Object backRegistration;
    private WatchLocation watchLocation;
    private ScrollView scroll;
    private final Map<String,Integer> readingPositions=new HashMap<>();
    private String renderedPage="";
    private int pendingReadingPosition;
    private JSONObject approach;
    private String approachMessage="";
    private final ApproachCache approachCache=new ApproachCache();

    private int scrollRevision,scrollRestoreY=-1;
    private boolean openingPage;
    private LinearLayout root,content;
    private TextView status;
    String view="near",screen="home";
    private String favoriteView="";
    private DepartureStyle commuterStyle=DepartureStyle.CLASSIC,detailStyle=DepartureStyle.CLASSIC;
    private DepartureRingDialog ringDialog;
    private boolean ringFullscreen;
    private static final String OPEN_DETAIL_KEY="openStationDetail";
    private List<Repo.Departure> monitorRows=Collections.emptyList();
    volatile boolean active=false;
    private volatile boolean fetching=false;
    private Repo.Stop detailStop, detailParentStation;
    private Repo.Departure selectedTrip;
    private static final java.time.ZoneId VIENNA = java.time.ZoneId.of("Europe/Vienna");
    private static final java.time.format.DateTimeFormatter CLOCK = java.time.format.DateTimeFormatter.ofPattern("HH:mm").withZone(VIENNA);
    String journeyId="";
    int journeyVariant=0;
    int journeyBoarding;
    private boolean detailFromJourney,detailFromStationFavorites,transferFromHome;
    private String detailMode="",detailRoute="",detailTowards="",locationMessage="",operationMessage="",settingsSection="";
    private float touchX,touchY;
    private boolean swipeConsumed,verticalGesture;
    private boolean locationDenied;
    private boolean modesFromHome,dataPausedForAlerts,alertsUnavailable,equipmentExpanded;
    private String alertsParentSection;
    private DisruptionFeed disruptions;
    private RequestScope alertsScope;
    RequestScope.ConnectionFactory alertsConnectionFactory;
    private Future<?> alertsRequest;
    private long alertsAttempt=-1;
    private final Runnable viewportRefresh=()->refresh();
    private final Runnable gatedRefresh=()->refresh();
    private final Runnable drawDepartures=()->{if(active&&!isFinishing())renderContent();};
    private final BroadcastReceiver screenState=new BroadcastReceiver(){public void onReceive(Context c,Intent intent){if(Intent.ACTION_SCREEN_OFF.equals(intent.getAction()))stopForegroundWork();else if(Intent.ACTION_SCREEN_ON.equals(intent.getAction()))startForegroundWork();}};
    private final Runnable departureTicker=new Runnable(){public void run(){
        if(!active)return;
        if(screen.equals("alerts"))refreshDisruptions(false);
        else {maybeUpdateTimetable(false);if(powerSaver.active&&locationScreen())startLocation(false);refresh();}
        handler.postDelayed(this,powerSaver.departureInterval());
    }};
    private final Runnable renderTicker=new Runnable(){public void run(){if(!active)return;if(!screen.equals("more")&&!screen.equals("file-import")&&!screen.equals("transfer"))renderContent();handler.postDelayed(this,powerSaver.renderInterval());}};
    @Override public void onCreate(Bundle state){
        super.onCreate(state);getWindow().setStatusBarColor(BG);getWindow().setNavigationBarColor(BG);
        getWindow().setFlags(WindowManager.LayoutParams.FLAG_FULLSCREEN,WindowManager.LayoutParams.FLAG_FULLSCREEN);
        repo=new Repo(this);view=repo.prefs.getString("view","near");if(!view.equals("fav"))view="near";
        String previousStyle=repo.prefs.getString(DepartureStyle.KEY,"classic");
        commuterStyle=DepartureStyle.stored(repo.prefs.getString(DepartureStyle.COMMUTER_KEY,previousStyle));
        detailStyle=DepartureStyle.stored(repo.prefs.getString(DepartureStyle.DETAIL_KEY,previousStyle));
        favoriteView=repo.prefs.getString("favoriteView","");if(!Arrays.asList("routes","stations","commuter").contains(favoriteView))favoriteView="";
        powerSaver=new WatchPowerSaver(repo.prefs.getBoolean("ultraBattery",false),repo.prefs.getBoolean("ultraBatteryActive",false));
        push=new WatchPush(this,repo,timetableNetwork,handler,()->{
            if(content!=null&&screen.equals("more")&&(settingsSection.isEmpty()||settingsSection.startsWith("push")))refreshMore();
            else if(content!=null&&screen.equals("alerts"))renderContent();
        });repo.onFavoritesChanged=push::favoritesChanged;
        boolean fromShortcut=getIntent().hasExtra("foama_shortcut")||getIntent().hasExtra("foama_stop");
        if(getIntent().getBooleanExtra("foama_alerts",false)){screen="alerts";dataPausedForAlerts=true;getIntent().removeExtra("foama_alerts");}
        Updater.clearDownloadCache(this);applyShortcut(getIntent());
        if(screen.equals("home")&&!fromShortcut)restoreStationDetail();
        IntentFilter screenFilter=new IntentFilter();screenFilter.addAction(Intent.ACTION_SCREEN_OFF);screenFilter.addAction(Intent.ACTION_SCREEN_ON);
        if(Build.VERSION.SDK_INT>=33)registerReceiver(screenState,screenFilter,Context.RECEIVER_NOT_EXPORTED);else registerReceiver(screenState,screenFilter);
        Updater.observeInstallStatus(installStatus);
        if(Build.VERSION.SDK_INT>=33)backRegistration=Api33Back.register(this);
        watchLocation=new WatchLocation((LocationManager)getSystemService(LOCATION_SERVICE),handler,getMainExecutor(),new WatchLocation.Callback(){
            public boolean onFix(Location fix){
                if(!active)return false;String beforeCity=repo.cities.current();Location before=repo.currentLocation;boolean changed=repo.acceptLocation(fix);
                if(!beforeCity.equals(repo.cities.current()))resetDepartureScope();
                if(repo.currentLocation==before)return false;
                updateLocationUi();if(changed)refresh();return true;
            }
            public void onStatus(String message){if(!active)return;locationMessage=message;updateLocationUi();}
        });
        scroll=new ScrollView(this){@Override protected void onLayout(boolean changed,int l,int t,int r,int b){super.onLayout(changed,l,t,r,b);if(scrollRestoreY>=0){super.scrollTo(0,scrollRestoreY);scrollRestoreY=-1;openingPage=false;}}};scroll.setBackgroundColor(BG);scroll.setFillViewport(true);scroll.setScrollbarFadingEnabled(true);scroll.setFocusable(true);
        scroll.setOnScrollChangeListener((v,x,y,oldX,oldY)->{handler.removeCallbacks(viewportRefresh);if(active)handler.postDelayed(viewportRefresh,120);});
        boolean small=getResources().getDisplayMetrics().widthPixels/getResources().getDisplayMetrics().density<210;
        root=vertical();root.setPadding(dp(small?16:20),dp(small?20:24),dp(small?16:20),dp(34));scroll.addView(root);setContentView(scroll);renderLayout();scroll.requestFocus();
    }
    @Override protected void onResume(){super.onResume();resumed=true;startForegroundWork();}
    private void startForegroundWork(){
        PowerManager power=(PowerManager)getSystemService(POWER_SERVICE);if(!resumed||active||(power!=null&&!power.isInteractive()))return;
        active=true;if(renderedPage.startsWith("transfer|")&&!screen.equals("transfer"))renderLayout();repo.ensureCityPosition();
        requests=new RequestScope();push.resume();batteryRegistered=true;Intent battery=registerReceiver(batteryReceiver,new IntentFilter(Intent.ACTION_BATTERY_CHANGED));readBattery(battery);if(locationScreen())startLocation(false);
        if(screen.equals("more")){refreshMore();if(settingsSection.isEmpty())push.checkAvailability();}
        handler.removeCallbacks(departureTicker);handler.removeCallbacks(renderTicker);
        handler.post(departureTicker);handler.postDelayed(renderTicker,powerSaver.renderInterval());consumePendingFile();
        resumeUpdateAfterPermission();
        if(screen.equals("home")||screen.equals("detail"))renderContent();
        if(ringFullscreen&&ringDialog==null)showFullScreenRings();
        else syncDetailDisplay();
    }
    private void stopForegroundWork(){stopForegroundWork(true);}
    private void stopForegroundWork(boolean stopUpdate){
        if(active)rememberStationDetail(scrollRestoreY>=0?scrollRestoreY:scroll.getScrollY());
        detailDisplay.show(null);
        suspendRingWindow();
        getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        if(batteryRegistered){unregisterReceiver(batteryReceiver);batteryRegistered=false;}
        boolean wasActive=active;active=false;handler.removeCallbacks(departureTicker);handler.removeCallbacks(renderTicker);handler.removeCallbacks(viewportRefresh);handler.removeCallbacks(gatedRefresh);handler.removeCallbacks(drawDepartures);stopRailRequest();stopAlertsRequest();stopLocation();requests.cancel();if(push!=null)push.pause();
        if(timetableScope!=null)timetableScope.cancel();if(timetableRequest!=null)timetableRequest.cancel(true);timetableRequest=null;timetableScope=null;timetableManual=false;
        if(departureRequest!=null)departureRequest.cancel(true);fetching=false;
        if(stopUpdate&&(updating||updateDialog!=null))finishUpdate("Update angehalten.","",false);
        cancelFileRead();filePreview=null;
        if(wasActive)repo.pause();if(transfer!=null){closeTransfer();screen=transferFromHome?"home":"more";settingsSection=transferParentSection;}
        if(!stopUpdate)setUpdateAwake(true);
    }
    @Override protected void onPause(){resumed=false;PowerManager power=(PowerManager)getSystemService(POWER_SERVICE);boolean visibleUpdate=updateDownloading&&!isFinishing()&&!isChangingConfigurations()&&(power==null||power.isInteractive());stopForegroundWork(!visibleUpdate);super.onPause();}
    @Override protected void onStop(){stopForegroundWork();super.onStop();}
    @Override protected void onDestroy(){resumed=false;stopForegroundWork();handler.removeCallbacksAndMessages(null);unregisterReceiver(screenState);Updater.removeInstallObserver(installStatus);if(Build.VERSION.SDK_INT>=33&&backRegistration!=null)Api33Back.unregister(this,backRegistration);network.shutdownNow();timetableNetwork.shutdownNow();railNetwork.shutdownNow();super.onDestroy();}
    private static final class Api33Back {
        static Object register(MainActivity app){android.window.OnBackInvokedCallback callback=app::navigateBack;app.getOnBackInvokedDispatcher().registerOnBackInvokedCallback(android.window.OnBackInvokedDispatcher.PRIORITY_DEFAULT,callback);return callback;}
        static void unregister(MainActivity app,Object callback){app.getOnBackInvokedDispatcher().unregisterOnBackInvokedCallback((android.window.OnBackInvokedCallback)callback);}
    }
    int dp(float n){return Math.round(getResources().getDisplayMetrics().density*n);}
    private GradientDrawable bg(int fill,int radius){GradientDrawable b=new GradientDrawable();b.setColor(fill);b.setCornerRadius(dp(radius));b.setStroke(dp(1),BORDER);return b;}
    private GradientDrawable surface(int fill,int stroke,int radius){GradientDrawable b=bg(fill,radius);b.setStroke(stroke==Color.TRANSPARENT?0:dp(1),stroke);return b;}
    private LinearLayout vertical(){LinearLayout l=new LinearLayout(this);l.setOrientation(LinearLayout.VERTICAL);return l;}
    private LinearLayout horizontal(){LinearLayout l=new LinearLayout(this);l.setOrientation(LinearLayout.HORIZONTAL);l.setGravity(Gravity.CENTER_VERTICAL);return l;}
    TextView text(String value,int size,int color,boolean bold){TextView t=new TextView(this);t.setText(value);t.setTextSize(size);t.setTextColor(color);t.setIncludeFontPadding(false);if(bold)t.setTypeface(null,1);return t;}
    private void space(LinearLayout parent,int height){parent.addView(new View(this),new LinearLayout.LayoutParams(1,dp(height)));}
    Button button(String label,String style){
        Button b=new Button(this);b.setAllCaps(false);b.setText(label);b.setTextSize(12);b.setTypeface(android.graphics.Typeface.create("sans-serif-medium",0));
        b.setGravity(Gravity.CENTER);b.setMinWidth(dp(48));b.setMinimumWidth(dp(48));b.setMinHeight(dp(48));b.setMinimumHeight(dp(48));b.setPadding(dp(9),dp(9),dp(9),dp(9));
        // Material's default tint/elevation must not replace our native mockup colours.
        b.setBackgroundTintList(null);b.setStateListAnimator(null);b.setElevation(0);
        int fill=style.equals("primary")?MINT:style.equals("selected")?0xff20443b:style.equals("danger")?0xff32212a:style.equals("quiet")?BG:CARD;
        int stroke=style.equals("primary")?MINT:style.equals("selected")?0xff427e68:style.equals("danger")?0xff69404d:style.equals("quiet")?Color.TRANSPARENT:BORDER;
        int ink=style.equals("primary")?0xff082b24:style.equals("selected")?0xffb8f3d6:style.equals("danger")?0xffffb6c0:style.equals("quiet")?MUTED:WHITE;
        StateListDrawable states=new StateListDrawable();
        if(style.equals("tab"))states.addState(new int[]{android.R.attr.state_selected},surface(0xff20443b,0xff427e68,24));
        states.addState(new int[]{android.R.attr.state_focused},surface(fill,MINT,24));
        states.addState(new int[]{},surface(fill,stroke,24));
        b.setBackground(new RippleDrawable(ColorStateList.valueOf(0x4873e0b7),states,null));
        b.setSelected(style.equals("selected"));
        b.setTextColor(style.equals("tab")?new ColorStateList(new int[][]{new int[]{android.R.attr.state_selected},new int[]{}},new int[]{0xffb8f3d6,MUTED}):ColorStateList.valueOf(ink));
        return b;
    }
    private void fullButton(LinearLayout parent,String label,Runnable action){fullButton(parent,label,"secondary",action);}
    private void fullButton(LinearLayout parent,String label,String style,Runnable action){Button b=button(label,style);parent.addView(b,new LinearLayout.LayoutParams(-1,-2));b.setOnClickListener(v->action.run());space(parent,7);}
    private TextView centered(LinearLayout parent,String value,int size,int color,boolean bold){TextView t=text(value,size,color,bold);t.setGravity(Gravity.CENTER);parent.addView(t,new LinearLayout.LayoutParams(-1,-2));return t;}
    private void menuRow(String title,String value,String mark,Runnable action){
        LinearLayout row=horizontal();row.setPadding(dp(10),dp(10),dp(10),dp(10));row.setBackground(new RippleDrawable(ColorStateList.valueOf(0x4073e0b7),bg(CARD,18),null));
        TextView icon=text(mark,19,MINT,true);icon.setGravity(Gravity.CENTER);row.addView(icon,new LinearLayout.LayoutParams(dp(26),-2));
        LinearLayout words=vertical();words.addView(text(title,14,WHITE,true));if(!value.isEmpty()){space(words,3);words.addView(text(value,12,MUTED,false));}
        LinearLayout.LayoutParams labels=new LinearLayout.LayoutParams(0,-2,1);labels.setMarginStart(dp(7));row.addView(words,labels);
        TextView arrow=text("›",21,MUTED,false);arrow.setGravity(Gravity.END);row.addView(arrow,new LinearLayout.LayoutParams(dp(15),-2));
        content.addView(row,new LinearLayout.LayoutParams(-1,-2));actionable(row,title+", "+value,action);space(content,7);
    }
    private LinearLayout card(LinearLayout parent){LinearLayout c=vertical();c.setPadding(dp(12),dp(10),dp(12),dp(10));c.setBackground(bg(CARD,18));LinearLayout.LayoutParams p=new LinearLayout.LayoutParams(-1,-2);p.bottomMargin=dp(8);parent.addView(c,p);return c;}
    private TextView badge(String route,String mode,boolean confirmed){TextView b=text(route,14,confirmed?WHITE:MUTED,true);b.setGravity(Gravity.CENTER);b.setPadding(dp(7),dp(5),dp(7),dp(5));b.setMinWidth(dp(40));b.setBackground(surface(confirmed?WearPolicy.lineColor(route,mode):CARD,confirmed?Color.TRANSPARENT:BORDER,6));b.setContentDescription("Linie "+route+(confirmed?"":" · keine aktuelle Abfahrt bestätigt"));return b;}
    private void actionable(View v,String description,Runnable action){v.setMinimumHeight(dp(48));v.setClickable(true);v.setFocusable(true);v.setContentDescription(description);v.setOnClickListener(x->action.run());}
    private LinearLayout homeTab(String name,String label,boolean star){
        boolean selected=view.equals(name);LinearLayout tab=vertical();tab.setGravity(Gravity.CENTER);tab.setPadding(0,0,0,0);tab.setSelected(selected);
        tab.setBackground(new InsetDrawable(new RippleDrawable(ColorStateList.valueOf(0x4873e0b7),surface(selected?0xff20443b:Color.TRANSPARENT,selected?0xff427e68:Color.TRANSPARENT,18),null),0,dp(6),0,dp(6)));
        ImageView icon=new ImageView(this);icon.setImageDrawable(new NavigationIcon(star,selected,selected?MINT:MUTED));icon.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO);tab.addView(icon,new LinearLayout.LayoutParams(dp(14),dp(14)));
        WatchLayout layout=WatchLayout.of(getResources());
        String visibleLabel=name.equals("fav")&&layout.largeText?"Favor.":label;
        TextView title=text(visibleLabel,12,selected?0xffb8f3d6:MUTED,true);title.setGravity(Gravity.CENTER);title.setMaxLines(2);title.setHorizontallyScrolling(false);
        LinearLayout.LayoutParams words=new LinearLayout.LayoutParams(-1,-2);words.topMargin=dp(2);tab.addView(title,words);
        actionable(tab,name.equals("near")?"In der Nähe":label,()->changeView(name));
        tab.setAccessibilityDelegate(new View.AccessibilityDelegate(){public void onInitializeAccessibilityNodeInfo(View host,android.view.accessibility.AccessibilityNodeInfo info){super.onInitializeAccessibilityNodeInfo(host,info);info.setClassName(Button.class.getName());info.setSelected(host.isSelected());}});
        return tab;
    }
    private FrameLayout settingsEntry() {
        FrameLayout gear=new FrameLayout(this);
        gear.setTag("settings-entry");
        ImageView icon=new ImageView(this);
        icon.setImageDrawable(new SettingsIcon(MINT));
        icon.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO);
        gear.addView(icon,new FrameLayout.LayoutParams(dp(22),dp(22),Gravity.CENTER));
        gear.setBackground(new InsetDrawable(new RippleDrawable(ColorStateList.valueOf(0x4873e0b7),
            surface(0xff172933,BORDER,18),null),dp(3),dp(6),dp(2),dp(6)));
        actionable(gear,"Einstellungen",this::openMore);
        gear.setAccessibilityDelegate(new View.AccessibilityDelegate(){
            @Override public void onInitializeAccessibilityNodeInfo(View host,android.view.accessibility.AccessibilityNodeInfo info){
                super.onInitializeAccessibilityNodeInfo(host,info);info.setClassName(Button.class.getName());
            }
        });
        return gear;
    }
    private LinearLayout transportShortcut(){
        LinearLayout target=vertical();target.setGravity(Gravity.CENTER);target.setPadding(dp(4),dp(3),dp(4),dp(3));
        target.setBackground(new RippleDrawable(ColorStateList.valueOf(0x4073e0b7),surface(BG,Color.TRANSPARENT,14),null));
        LinearLayout row=horizontal();row.setGravity(Gravity.CENTER);row.setPadding(dp(8),0,dp(8),0);
        ArrayList<String> enabled=new ArrayList<>();
        for(int i=0;i<WearPolicy.MODES.length;i++)if(repo.modeAllowed(WearPolicy.MODES[i]))enabled.add(WearPolicy.MODE_LABELS[i]);
        int available=getResources().getDisplayMetrics().widthPixels-root.getPaddingLeft()-root.getPaddingRight()-dp(34);
        if(screen.equals("home")&&view.equals("near"))available-=dp(48);
        int iconSize=Math.min(dp(18),Math.max(dp(10),available/Math.max(1,enabled.size())-dp(3)));
        for(int i=0;i<WearPolicy.MODES.length;i++)if(repo.modeAllowed(WearPolicy.MODES[i])){
            ImageView icon=new ImageView(this);icon.setImageDrawable(new TransportIcon(WearPolicy.MODES[i],MINT));icon.setContentDescription(WearPolicy.MODE_LABELS[i]);icon.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO);
            LinearLayout.LayoutParams item=new LinearLayout.LayoutParams(iconSize,iconSize);item.setMarginEnd(dp(3));row.addView(icon,item);
        }
        if(enabled.isEmpty()){TextView empty=text("Keine Verkehrsmittel",12,MUTED,false);empty.setMaxLines(1);empty.setEllipsize(TextUtils.TruncateAt.END);row.addView(empty,new LinearLayout.LayoutParams(0,-2,1));}
        row.addView(text("›",18,MUTED,false),new LinearLayout.LayoutParams(dp(10),-2));target.addView(row,new LinearLayout.LayoutParams(-1,-2));
        actionable(target,"Verkehrsmittel für In der Nähe: "+(enabled.isEmpty()?"keine aktiviert":String.join(", ",enabled))+". Einstellungen öffnen",()->{modesFromHome=true;screen="more";settingsSection="modes";renderLayout();});
        target.setTag("transport-shortcut");target.setAccessibilityDelegate(new View.AccessibilityDelegate(){public void onInitializeAccessibilityNodeInfo(View host,android.view.accessibility.AccessibilityNodeInfo info){super.onInitializeAccessibilityNodeInfo(host,info);info.setClassName(Button.class.getName());}});
        if(screen.equals("home")&&view.equals("near")){LinearLayout tools=horizontal();tools.addView(target,new LinearLayout.LayoutParams(0,-2,1));Button mapButton=button("Karte","quiet");tools.addView(mapButton,new LinearLayout.LayoutParams(dp(48),-2));mapButton.setOnClickListener(v->openMap(null));content.addView(tools,new LinearLayout.LayoutParams(-1,-2));}else content.addView(target,new LinearLayout.LayoutParams(-1,-2));space(content,1);return target;
    }
    private LinearLayout stationPanel(Repo.Stop stop, boolean favoriteView) {
        LinearLayout panel = card(content);
        panel.setPadding(dp(7),dp(1),dp(7),dp(5));
        panel.setTag((favoriteView?"favorite-station:":"near-station:")+stop.id);
        panel.setTag(at.andrew.foamawien.R.id.station_id,stop.id);
        LinearLayout header = horizontal();
        header.setGravity(Gravity.CENTER_VERTICAL);
        header.setPadding(dp(6),dp(2),dp(6),dp(2));
        LinearLayout words = vertical();
        words.addView(text(stop.name,15,WHITE,true));
        String walk = "";
        if (repo.reliableLocation() && repo.airDistance(stop) <= 2000) {
            walk = "ca. "+Math.max(1,(int)Math.ceil(repo.walkMinutes(stop)))+" Min. zu Fuß";
            space(words,2);words.addView(text(walk,12,MUTED,false));
        }
        header.addView(words,new LinearLayout.LayoutParams(0,-2,1));
        TextView chevron = text("›",22,MINT,false);
        chevron.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO);
        header.addView(chevron);
        header.setBackground(new RippleDrawable(ColorStateList.valueOf(0x4073e0b7),surface(CARD,Color.TRANSPARENT,10),null));
        panel.addView(header,new LinearLayout.LayoutParams(-1,-2));
        actionable(header, stop.name+(walk.isEmpty()?"":", "+walk)+", alle Abfahrten", () -> openConnection(stop,"",""));
        if (WatchLayout.of(getResources()).width < 210) header.setMinimumHeight(dp(40));
        return panel;
    }

    private DepartureStyle displayStyle() {
        if (screen.equals("home")) return showingCommuter()?commuterStyle:DepartureStyle.CLASSIC;
        return detailStyle;
    }

    private TextView departureNumber(String value,int size) {
        boolean board=displayStyle()==DepartureStyle.BOARD;
        TextView number = text(value,size,board?0xffffd795:WHITE,true);
        if (board) number.setTypeface(android.graphics.Typeface.MONOSPACE,1);
        return number;
    }

    private void addDepartureQuality(Repo.Departure departure) {
        String quality = repo.quality(departure);
        int ink, background, stroke;
        String label, description;
        switch (quality) {
            case "LIVE":
                label="LIVE";description="Abfahrt in Echtzeit";ink=0xffc9f8e4;background=0xff173d32;stroke=0xff427e68;
                break;
            case "FAHRPLAN":
                label="FAHRPLAN";description="Abfahrt laut Fahrplan";ink=0xffe2effa;background=0xff233b50;stroke=0xff4b708d;
                break;
            case "Fällt aus":
                label="FÄLLT AUS";description="Die Fahrt fällt aus";ink=0xffffbfc4;background=0xff472a31;stroke=0xffa95e68;
                break;
            default:
                label="ÄLTER";description="Die letzte Prognose ist veraltet";ink=0xffffd795;background=0xff43341e;stroke=0xff946438;
        }
        TextView pill = text(label,13,ink,true);
        pill.setContentDescription(description);
        pill.setTag("departure-quality");
        pill.setGravity(Gravity.CENTER);
        pill.setPadding(dp(10),dp(5),dp(10),dp(5));
        pill.setBackground(surface(background,stroke,20));
        LinearLayout.LayoutParams params = new LinearLayout.LayoutParams(-2,-2);
        params.gravity=Gravity.CENTER_HORIZONTAL;params.topMargin=dp(5);
        content.addView(pill,params);
    }

    private static String ringLine(String route) {
        return route.toUpperCase(Locale.ROOT).replaceAll("\\s+","");
    }

    private List<Repo.Departure> ringCandidates(List<Repo.Departure> sortedRows,boolean distinctLines) {
        List<Repo.Departure> rings=new ArrayList<>(DepartureRingsView.COLORS.length);
        Set<String> seen=new HashSet<>();
        long now=System.currentTimeMillis();
        for(Repo.Departure row:sortedRows){
            if(row.cancelled||row.when<now||!row.offline&&!repo.sourceRecent(row,now))continue;
            if(seen.add(distinctLines?ringLine(row.route):row.key()))rings.add(row);
            if(rings.size()==DepartureRingsView.COLORS.length)break;
        }
        return rings;
    }

    private List<Repo.Departure> stationRingCandidates(Repo.Stop station,List<Repo.Departure> stationRows) {
        if(detailStyle!=DepartureStyle.RINGS)return Collections.emptyList();
        if(!detailFromStationFavorites)return ringCandidates(stationRows,false);
        List<Repo.Favorite> saved=repo.favoritesAt(station);
        boolean distinctLines=saved.stream().noneMatch(favorite -> favorite.route.isEmpty()) &&
            saved.stream().map(favorite -> ringLine(favorite.route)).distinct().limit(2).count()>1;
        return ringCandidates(repo.stationDepartures(station,true,saved),distinctLines);
    }

    private void updateFullScreenDepartures(){
        if(showingCommuter()){
            monitorRows=repo.commuterBoard==null?Collections.emptyList():ringCandidates(repo.commuterBoard.departures(repo),false);
        }else if(screen.equals("detail")&&detailStop!=null){
            Repo.Stop station=repo.railBoards.representative(detailStop);
            monitorRows=stationRingCandidates(station,detailRingRows(station,detailGroups()));
        }
        ringDialog.update(monitorRows,repo);
    }

    private void ringLegend(LinearLayout parent,Repo.Departure row,int index,boolean showBoarding,Repo.Stop parentStation) {
        Repo.Stop source = repo.findStop(row.stopKey);
        if (source==null) return;
        LinearLayout item=horizontal();
        item.setGravity(Gravity.CENTER_VERTICAL);
        item.setPadding(dp(3),dp(3),dp(3),dp(3));
        item.setBackground(new RippleDrawable(ColorStateList.valueOf(0x4073e0b7),surface(CARD,Color.TRANSPARENT,10),null));
        int colour=DepartureRingsView.COLORS[index];
        TextView line=text(row.route,12,colour,true);
        line.setMinWidth(dp(29));line.setMaxWidth(dp(60));line.setGravity(Gravity.CENTER);
        item.addView(line,new LinearLayout.LayoutParams(-2,-2));
        LinearLayout words=vertical();
        TextView destination=text(row.towards,12,WHITE,true);
        destination.setMaxLines(2);destination.setEllipsize(TextUtils.TruncateAt.END);
        words.addView(destination);
        if (showBoarding) words.addView(text(source.name,11,MUTED,false));
        LinearLayout.LayoutParams column = new LinearLayout.LayoutParams(0,-2,1);
        column.setMarginStart(dp(5));column.setMarginEnd(dp(4));
        item.addView(words,column);
        int minutes=repo.countdown(row);
        LinearLayout timing=vertical();
        timing.setGravity(Gravity.END);
        timing.addView(text(minutes+"′",16,colour,true));
        String quality=ringQuality(repo.quality(row));
        TextView sourceLabel=text(quality,11,quality.equals("Live")?MINT:MUTED,true);
        sourceLabel.setTag("ring-quality");
        timing.addView(sourceLabel);
        item.addView(timing,new LinearLayout.LayoutParams(-2,-2));
        item.setTag(at.andrew.foamawien.R.id.station_id,source.id);
        parent.addView(item,new LinearLayout.LayoutParams(-1,-2));
        actionable(item,row.route+" Richtung "+row.towards+", ab "+source.name+", "+minutes+" Minuten, "+departureStatus(source,row),
            () -> openTrip(source,row,parentStation));
    }

    static String ringQuality(String quality) {
        if(quality.equals("LIVE"))return "Live";
        if(quality.equals("FAHRPLAN"))return "Fahrplan";
        return quality.equals("ÄLTER")?"Älter":quality;
    }

    private void renderRings(List<Repo.Departure> rows,boolean showBoarding,Repo.Stop parentStation) {
        monitorRows=rows;
        if (rows.isEmpty()) return;
        LinearLayout panel=card(content);
        panel.setTag("departure-rings");
        panel.setPadding(dp(7),dp(5),dp(7),dp(4));
        FrameLayout face=new FrameLayout(this);
        int size=dp(WatchLayout.of(getResources()).width<210?84:96);
        int[] minutes=rows.stream().mapToInt(repo::countdown).toArray();
        face.addView(new DepartureRingsView(this,minutes),new FrameLayout.LayoutParams(-1,-1));
        TextView count=text(minutes[0]+"′",minutes[0]>99?17:minutes[0]>9?21:27,WHITE,true);
        count.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO);
        face.addView(count,new FrameLayout.LayoutParams(-2,-2,Gravity.CENTER));
        ringAction(face,minutes[0]);
        LinearLayout.LayoutParams faceSize=new LinearLayout.LayoutParams(size,size);
        faceSize.gravity=Gravity.CENTER_HORIZONTAL;
        panel.addView(face,faceSize);
        centered(panel,"Vollkreis = 30 Min.",11,MUTED,false);
        for (int i=0;i<rows.size();i++) ringLegend(panel,rows.get(i),i,showBoarding,parentStation);
    }

    private void ringAction(FrameLayout face,int minutes) {
        face.setTag("departure-rings-open");
        actionable(face,minutes+" Minuten. Abfahrtsringe im Vollbild öffnen",() -> {
            if(ringDialog!=null) return;
            ringFullscreen=true;
            rememberStationDetail(scroll.getScrollY());
            showFullScreenRings();
        });
    }

    private void showFullScreenRings(){
        DepartureRingDialog dialog=new DepartureRingDialog(this,detailDisplay);
        ringDialog=dialog;
        dialog.setOnDismissListener(closed->{
            if(ringDialog!=dialog)return;
            ringDialog=null;ringFullscreen=false;
            syncDetailDisplay();
            rememberStationDetail(scroll.getScrollY());
            renderContent();
        });
        dialog.update(monitorRows,repo);
        dialog.show();
        syncDetailDisplay();
    }

    private void syncDetailDisplay(){
        Window target=null;
        if(active){
            if(ringDialog!=null&&ringDialog.isShowing())target=ringDialog.getWindow();
            else if(screen.equals("detail"))target=getWindow();
        }
        detailDisplay.show(target);
    }

    private void suspendRingWindow(){
        DepartureRingDialog window=ringDialog;
        ringDialog=null;
        if(window!=null)window.dismiss();
    }

    private void addDetailCountdown(Repo.Departure departure,String value) {
        TextView countdown=departureNumber(value,54);
        countdown.setGravity(Gravity.CENTER);
        if (departure!=null&&!departure.cancelled) countdown.setContentDescription("In "+repo.countdown(departure)+" Minuten");
        countdown.setTag("departure-countdown");
        content.addView(countdown,new LinearLayout.LayoutParams(-1,-2));
    }

    private String departureStatus(Repo.Stop source, Repo.Departure departure) {
        if (departure.cancelled) return "Fällt aus";
        String info = departure.platform.isEmpty()?"":(RailBoards.isRail(source)?"Gleis ":"Steig ")+departure.platform+" · ";
        String quality = repo.quality(departure);
        info += quality.equals("LIVE")?"Live":quality.equals("ÄLTER")?"Älter":"Fahrplan";
        if (repo.feasibility(source,departure).contains("Knapp")) info += " · Knapp";
        if (departure.notice) info += " · Hinweis";
        return info;
    }

    private void departureRow(LinearLayout parent, Repo.Departure departure, Repo.Stop station, boolean onStationPage) {
        departureRow(parent,departure,station,onStationPage,false);
    }
    private void departureRow(LinearLayout parent, Repo.Departure departure, Repo.Stop station, boolean onStationPage, boolean showBoarding) {
        Repo.Stop source = repo.findStop(departure.stopKey);
        if (source == null) return;
        View line = new View(this);
        line.setBackgroundColor(BORDER);
        parent.addView(line,new LinearLayout.LayoutParams(-1,dp(1)));
        LinearLayout row = vertical();
        row.setTag(at.andrew.foamawien.R.id.station_id,source.id);
        row.setPadding(dp(6),dp(1),dp(6),dp(5));
        int rowBackground=displayStyle()==DepartureStyle.BOARD?0xff111b23:CARD;
        row.setBackground(new RippleDrawable(ColorStateList.valueOf(0x4073e0b7),surface(rowBackground,Color.TRANSPARENT,10),null));
        LinearLayout first = horizontal();
        first.setGravity(Gravity.CENTER_VERTICAL);
        WatchLayout layout = WatchLayout.of(getResources());
        boolean stacked = layout.width < 210 || layout.largeText;
        TextView route = badge(departure.route,departure.mode,true);
        route.setTextSize(12);route.setMinWidth(dp(32));route.setMaxWidth(dp(68));
        first.addView(route);
        TextView direction = text(departure.towards,13,WHITE,true);
        direction.setMaxLines(2);direction.setEllipsize(TextUtils.TruncateAt.END);
        if (!stacked) {
            LinearLayout.LayoutParams words = new LinearLayout.LayoutParams(0,-2,1);
            words.setMarginStart(dp(6));words.setMarginEnd(dp(4));
            first.addView(direction,words);
        }
        String minutes = departure.cancelled?"—":repo.countdown(departure)+"′";
        TextView count = departureNumber(minutes,28);
        if (departure.cancelled) count.setTextColor(MUTED);
        if (stacked) {
            count.setGravity(Gravity.CENTER);
            count.setPadding(0,0,dp(24),0);
            first.addView(count,new LinearLayout.LayoutParams(0,-2,1));
        } else first.addView(count);
        row.addView(first,new LinearLayout.LayoutParams(-1,-2));
        if (stacked) {
            space(row,2);
            row.addView(direction);
        }
        String status = departureStatus(source,departure);
        if (showBoarding) {
            space(row,2);
            row.addView(text(source.name,12,MINT,true));
        }
        space(row,2);
        row.addView(text(status,12,departure.cancelled?0xffffa39f:status.contains("Knapp")?AMBER:MUTED,false));
        parent.addView(row,new LinearLayout.LayoutParams(-1,-2));
        actionable(row,departure.route+" Richtung "+departure.towards+", "
            +(showBoarding?"ab "+source.name+", ":"")+(departure.cancelled?"":repo.countdown(departure)+" Minuten, ")+status,
            () -> openTrip(source,departure,onStationPage?station:null));
    }
    private void renderLayout(){
        String next=pageKey();
        if(ringFullscreen&&!renderedPage.isEmpty()&&!renderedPage.equals(next)){
            ringFullscreen=false;
            suspendRingWindow();
        }
        syncDetailDisplay();
        if(scroll!=null&&!renderedPage.isEmpty())readingPositions.put(renderedPage,scroll.getScrollY());
        pendingReadingPosition=readingPositions.getOrDefault(next,0);renderedPage=next;
        rememberStationDetail(pendingReadingPosition);
        openingPage=true;scrollRevision++;
        root.removeAllViews();
        int width=Math.round(getResources().getDisplayMetrics().widthPixels/getResources().getDisplayMetrics().density);
        boolean mainScreen=screen.equals("home");
        WatchLayout layout=WatchLayout.of(getResources());
        root.setPadding(dp(layout.padding),dp(mainScreen?4:screen.equals("transfer")?Math.round((width-Math.min(156,Math.round(width*.69f)))/2f):width<210?16:24),dp(layout.padding),dp(34));
        if(mainScreen){
            // The title uses the round cap and the navigation's empty upper
            // inset, so its text does not add another full row above departures.
            FrameLayout header=new FrameLayout(this);
            TextView brand=text(CityProfiles.name(repo.cities.current()),12,MUTED,true);brand.setGravity(Gravity.CENTER);brand.setTag("main-title");brand.setSingleLine(true);brand.setHorizontallyScrolling(false);brand.setAccessibilityHeading(true);
            header.addView(brand,new FrameLayout.LayoutParams(-1,-2,Gravity.TOP|Gravity.CENTER_HORIZONTAL));
            LinearLayout tabs=horizontal();tabs.setTag("main-navigation");tabs.setBackground(new InsetDrawable(surface(0xff09141d,BORDER,19),0,dp(6),0,dp(6)));
            tabs.addView(homeTab("near","Nähe",false),new LinearLayout.LayoutParams(0,dp(layout.tabHeight),1));
            tabs.addView(homeTab("fav","Favoriten",true),new LinearLayout.LayoutParams(0,dp(layout.tabHeight),1));
            tabs.addView(settingsEntry(),new LinearLayout.LayoutParams(dp(48),dp(layout.tabHeight)));
            header.addView(tabs,new FrameLayout.LayoutParams(Math.min(dp(210),getResources().getDisplayMetrics().widthPixels-root.getPaddingLeft()-root.getPaddingRight()),dp(layout.tabHeight),Gravity.BOTTOM|Gravity.CENTER_HORIZONTAL));
            float extraTitleSpace=Math.max(0,getResources().getConfiguration().fontScale-1)*14;
            root.addView(header,new LinearLayout.LayoutParams(-1,dp(layout.tabHeight+8+extraTitleSpace)));
        }
        status=text("",12,AMBER,false);status.setGravity(Gravity.CENTER);status.setPadding(0,0,0,dp(7));root.addView(status);
        content=vertical();root.addView(content);renderContent();
        restoreScroll(pendingReadingPosition);
    }
    private String pageKey(){return screen+"|"+(screen.equals("home")?view+"|"+favoriteView:screen.equals("detail")||screen.equals("approach")?(detailStop==null?"":detailStop.id)+"|"+detailRoute+"|"+detailTowards:screen.equals("journey")?journeyId+"|"+journeyVariant+"|"+journeyBoarding:screen.equals("more")?settingsSection:"");}

    private void rememberStationDetail(int scrollY){
        if(!screen.equals("detail")||detailStop==null){
            if(!screen.equals("approach")&&repo.prefs.contains(OPEN_DETAIL_KEY))repo.prefs.edit().remove(OPEN_DETAIL_KEY).apply();
            return;
        }
        try{
            JSONObject detail=new JSONObject().put("stop",detailStop.id).put("route",detailRoute)
                .put("towards",detailTowards).put("mode",detailMode).put("rings",ringFullscreen)
                .put("stationFavorites",detailFromStationFavorites).put("scroll",Math.max(0,scrollY));
            if(detailParentStation!=null)detail.put("parent",detailParentStation.id);
            if(detailFromJourney)detail.put("journey",journeyId).put("variant",journeyVariant).put("boarding",journeyBoarding);
            if(selectedTrip!=null)detail.put("trip",new JSONObject().put("when",selectedTrip.when)
                .put("scheduled",selectedTrip.scheduled).put("service",selectedTrip.trainService).put("rbl",selectedTrip.rbl));
            repo.prefs.edit().putString(OPEN_DETAIL_KEY,detail.toString()).apply();
        }catch(JSONException ignored){}
    }

    private void restoreStationDetail(){
        String stored=repo.prefs.getString(OPEN_DETAIL_KEY,"");
        if(stored.isEmpty()||stored.length()>4096)return;
        try{
            JSONObject detail=new JSONObject(stored);
            Repo.Stop stop=repo.findStop(detail.optString("stop"));
            if(stop==null)return;
            detailStop=stop;screen="detail";
            detailRoute=JourneyStore.text(detail.opt("route"),40);
            detailTowards=JourneyStore.text(detail.opt("towards"),160);
            detailMode=JourneyStore.text(detail.opt("mode"),12);
            detailParentStation=repo.findStop(detail.optString("parent"));
            detailFromStationFavorites=detail.optBoolean("stationFavorites");
            journeyId=JourneyStore.text(detail.opt("journey"),80);
            detailFromJourney=!journeyId.isEmpty()&&repo.journeys.get(journeyId)!=null;
            journeyVariant=Math.max(0,Math.min(15,detail.optInt("variant")));
            journeyBoarding=Math.max(0,Math.min(31,detail.optInt("boarding")));
            JSONObject trip=detail.optJSONObject("trip");
            if(trip!=null&&trip.optLong("when")>0){
                selectedTrip=new Repo.Departure();
                selectedTrip.when=trip.optLong("when");selectedTrip.scheduled=trip.optLong("scheduled");
                selectedTrip.trainService=JourneyStore.text(trip.opt("service"),40);
                selectedTrip.rbl=JourneyStore.text(trip.opt("rbl"),12);
            }
            ringFullscreen=detailStyle==DepartureStyle.RINGS&&detail.optBoolean("rings");
            readingPositions.put(pageKey(),Math.max(0,Math.min(100000,detail.optInt("scroll"))));
        }catch(JSONException ignored){}
    }
    void changeView(String name) {
        boolean resumeLocation = showingCommuter();
        if (!screen.equals("home") || !view.equals(name)) resetDepartureScope();
        view=name;screen="home";
        repo.prefs.edit().putString("view",name).apply();
        renderLayout();
        if (active && resumeLocation && locationScreen()) startLocation(false);
        if (showingCommuter()) stopLocation();
        refresh();
    }
    private boolean favoriteRoutes(){return favoriteView.equals("routes");}
    private boolean showingCommuter(){return screen.equals("home") && view.equals("fav") && favoriteView.equals("commuter");}
    private void changeFavoriteView(String name) {
        if (!Arrays.asList("routes","stations","commuter").contains(name) || name.equals(favoriteView)) return;
        boolean hadCommuter = showingCommuter();
        favoriteView=name;
        repo.prefs.edit().putString("favoriteView",name).apply();
        if (showingCommuter()) stopLocation();
        else if (hadCommuter && active) startLocation(false);
        renderLayout();refresh();
    }
    private void favoriteSwitcher() {
        LinearLayout row=horizontal();row.setTag("favorite-switch");
        row.setBackground(new InsetDrawable(surface(0xff09141d,BORDER,16),0,dp(10),0,dp(6)));
        row.setPadding(0,0,0,0);
        String selectedView=showingCommuter()?"commuter":favoriteRoutes()?"routes":"stations";
        WatchLayout layout=WatchLayout.of(getResources());
        String[] keys={"stations","routes","commuter"};
        String[] labels={layout.largeText&&layout.width<212?"Halte":"Stationen","Routen","Tafeln"};
        String[] names={"Haltestellen & Linien","Gespeicherte Routen","Abfahrtstafeln"};
        for (int i=0;i<keys.length;i++) {
            String name=keys[i];
            boolean selected=selectedView.equals(name);
            Button tab=button(labels[i],selected?"selected":"secondary");
            tab.setIncludeFontPadding(false);tab.setSingleLine(true);tab.setHorizontallyScrolling(false);
            tab.setTextSize(11);
            StateListDrawable states=new StateListDrawable();
            int fill=selected?0xff20443b:Color.TRANSPARENT;
            states.addState(new int[]{android.R.attr.state_focused},surface(fill,MINT,14));
            states.addState(new int[]{},surface(fill,selected?0xff427e68:Color.TRANSPARENT,14));
            tab.setBackground(new InsetDrawable(new RippleDrawable(ColorStateList.valueOf(0x4873e0b7),states,null),dp(2),dp(10),dp(2),dp(6)));
            tab.setPadding(dp(2),dp(4),dp(2),0);
            tab.setContentDescription(names[i]);tab.setOnClickListener(v->changeFavoriteView(name));
            row.addView(tab,new LinearLayout.LayoutParams(0,dp(48),1));
        }
        int width = Math.min(dp(204),getResources().getDisplayMetrics().widthPixels-root.getPaddingLeft()-root.getPaddingRight());
        LinearLayout.LayoutParams compact=new LinearLayout.LayoutParams(width,dp(48));compact.gravity=Gravity.CENTER_HORIZONTAL;
        content.addView(row,compact);space(content,1);
    }
    void openConnection(Repo.Stop stop,String route,String towards){openConnection(stop,route,towards,"");}
    void openConnection(Repo.Stop stop,String route,String towards,String mode) {
        selectedTrip = null;
        detailParentStation = null;
        showConnection(stop,route,towards,mode);
    }
    private void openTrip(Repo.Stop stop, Repo.Departure departure, Repo.Stop parentStation) {
        selectedTrip = departure;
        detailParentStation = parentStation;
        showConnection(stop,departure.route,departure.towards,departure.mode);
    }
    private void showConnection(Repo.Stop stop,String route,String towards,String mode) {
        if(!screen.equals("detail")){
            detailFromJourney=screen.equals("journey");
            detailFromStationFavorites=screen.equals("home")&&view.equals("fav")&&!favoriteRoutes()&&!showingCommuter();
        }
        resetDepartureScope();
        detailMode = mode;detailStop = stop;detailRoute = route;detailTowards = towards;
        screen = "detail";renderLayout();refresh();
    }
    private void resetDepartureScope() {
        handler.removeCallbacks(gatedRefresh);stopRailRequest();requests.cancel();
        if(departureRequest!=null)departureRequest.cancel(true);
        requests=new RequestScope();fetching=false;
    }
    void openJourney(String id){if(repo.journeys.get(id)==null)return;resetDepartureScope();journeyId=id;journeyBoarding=0;journeyVariant=0;screen="journey";renderLayout();refresh();}
    void openRoutes(){
        if(screen.equals("home")&&view.equals("fav")&&!favoriteView.equals("routes")){
            changeFavoriteView("routes");return;
        }
        favoriteView="routes";
        repo.prefs.edit().putString("favoriteView","routes").apply();
        changeView("fav");
    }
    @Override protected void onNewIntent(Intent intent){
        super.onNewIntent(intent);setIntent(intent);
        if(intent.getBooleanExtra("foama_alerts",false)){
            permissionUpdate=null;cancelUpdate();intent.removeExtra("foama_alerts");openAlerts(null);
        }else if(intent.hasExtra("foama_shortcut")||intent.hasExtra("foama_stop")){
            applyShortcut(intent);permissionUpdate=null;cancelUpdate();stopAlertsRequest();
            renderLayout();refresh();
        }
    }
    private void applyShortcut(Intent intent){
        String shortcut=intent.getStringExtra("foama_shortcut");if(shortcut!=null){screen="home";view=shortcut.equals("fav")?"fav":"near";intent.removeExtra("foama_shortcut");}
        Repo.Stop stop=repo.findStop(intent.getStringExtra("foama_stop"));if(stop!=null){screen="detail";detailStop=stop;detailRoute=intent.getStringExtra("foama_route");if(detailRoute==null)detailRoute="";detailTowards="";detailMode="";selectedTrip=null;detailParentStation=null;detailFromJourney=detailFromStationFavorites=false;intent.removeExtra("foama_stop");}
    }
    private void openAlerts(String parentSection){
        if(transfer!=null)closeTransfer();
        dataPausedForAlerts=true;stopLocation();resetDepartureScope();
        alertsParentSection=parentSection;equipmentExpanded=false;
        screen="alerts";renderLayout();refreshDisruptions(false);
    }
    private void stopAlertsRequest(){
        if(alertsScope==null)return;
        alertsScope.cancel();if(alertsRequest!=null)alertsRequest.cancel(true);
        alertsScope=null;alertsRequest=null;alertsAttempt=-1;
    }
    private void refreshDisruptions(boolean force){
        if(!active||!screen.equals("alerts")||alertsScope!=null)return;
        long elapsed=SystemClock.elapsedRealtime();
        if(!force&&alertsAttempt>=0&&elapsed-alertsAttempt<DisruptionFeed.REFRESH_MS)return;
        alertsAttempt=elapsed;
        if(alertsConnectionFactory==null&&!OfflineTimetable.online(this)){
            alertsUnavailable=true;renderContent();return;
        }
        RequestScope scope=alertsConnectionFactory==null?new RequestScope():new RequestScope(alertsConnectionFactory);
        alertsScope=scope;alertsUnavailable=false;renderContent();
        alertsRequest=network.submit(()->{
            DisruptionFeed fetched=null;
            try{fetched=DisruptionFeed.fetch(scope);}catch(Exception ignored){}
            DisruptionFeed result=fetched;
            handler.post(()->{
                if(!active||!screen.equals("alerts")||alertsScope!=scope||scope.isCancelled())return;
                alertsScope=null;alertsRequest=null;alertsUnavailable=result==null;
                if(result!=null&&(disruptions==null||result.checkedAt>=disruptions.checkedAt))disruptions=result;
                renderContent();
            });
        });
    }
    private void openMore(){stopRailRequest();modesFromHome=false;screen="more";settingsSection="";renderLayout();push.checkAvailability();}
    private List<Repo.Stop> targets(){
        if(screen.equals("journey-options"))return journeyOptionTargets();if(screen.equals("journey"))return journeyTargets();
        if ((screen.equals("detail")||screen.equals("approach")) && detailStop!=null) {
            boolean station=screen.equals("detail")&&(detailRoute.isEmpty()||stationMonitorActive());
            return station?repo.stationSources(detailStop):Collections.singletonList(detailStop);
        }
        if (showingCommuter()) return repo.commuterBoard==null?Collections.emptyList():repo.commuterBoard.stops();
        if(screen.equals("home")&&view.equals("fav")&&!favoriteRoutes())return new ArrayList<>(repo.favoriteStops());
        if(view.equals("fav")){ArrayList<Repo.Stop> out=new ArrayList<>();JSONArray journeys=repo.cityJourneys();for(int i=0;i<journeys.length();i++){List<JSONObject> legs=JourneyStore.boardings(journeys.optJSONObject(i));if(!legs.isEmpty()){Repo.Stop stop=repo.findStop(legs.get(0).optJSONObject("from").optString("stopId"));if(stop!=null&&!out.contains(stop))out.add(stop);}}return out;}ArrayList<Repo.Stop> near=repo.nearby();return new ArrayList<>(near.subList(0,Math.min(12,near.size())));
    }
    private boolean stationMonitorActive(){return detailStyle==DepartureStyle.RINGS&&!detailFromJourney;}
    private void stopRailRequest() {
        if (railScope != null) railScope.cancel();
        if (railRequest != null) railRequest.cancel(true);
        railScope = null;railRequest = null;railQuery = null;
    }

    private List<RailBoards.Query> commuterRailQueries() {
        if (repo.commuterBoard==null) return Collections.emptyList();
        Set<String> visible = StationViewport.visible(content,scroll,dp(8));
        List<RailBoards.Query> shown = new ArrayList<>(), fallback = new ArrayList<>();
        Set<String> seen = new HashSet<>();
        for (CommuterBoard.Entry entry : repo.commuterBoard.entries) {
            if (!RailBoards.isRail(entry.stop)) continue;
            RailBoards.Query query = new RailBoards.Query(entry);
            if (!seen.add(query.key())) continue;
            (visible.contains(entry.stop.id)?shown:fallback).add(query);
        }
        // Include entries that are waiting on data so one visible station does not monopolize the rail budget.
        shown.addAll(fallback);
        return shown;
    }

    private List<RailBoards.Query> railQueries() {
        if (showingCommuter()) return commuterRailQueries();
        List<RailBoards.Query> queries = new ArrayList<>();
        if (screen.equals("detail") && detailStop != null) {
            Repo.Stop rail = repo.railBoards.railAt(detailStop);
            boolean station=stationMonitorActive()||detailRoute.isEmpty();
            if (rail != null && (station || RailBoards.isRail(detailStop)))
                queries.add(new RailBoards.Query(rail,station?"":detailRoute,station?"":detailTowards));
        } else if (screen.equals("home") && (!view.equals("fav") || !favoriteRoutes())) {
            Set<String> visible = StationViewport.visible(content,scroll,dp(8));
            if (view.equals("fav")) {
                for (Map.Entry<String,List<Repo.Favorite>> entry : repo.favoriteGroups().entrySet()) {
                    Repo.Stop rail = repo.railBoards.railAt(repo.findStop(entry.getKey()));
                    if (rail == null || !visible.contains(entry.getKey()) && !visible.contains(rail.id)) continue;
                    boolean whole = entry.getValue().stream().anyMatch(f -> f.route.isEmpty());
                    List<Repo.Favorite> lines = new ArrayList<>();
                    for (Repo.Favorite f : entry.getValue()) {
                        if (f.route.isEmpty()) continue;
                        if (rail.id.equals(f.stopId) || RailBoards.localTrain(f.mode.isEmpty()?Repo.railMode(f.route):f.mode)) lines.add(f);
                    }
                    if (whole || lines.size() > 1) queries.add(new RailBoards.Query(rail,"",""));
                    else if (lines.size() == 1) queries.add(new RailBoards.Query(rail,lines.get(0).route,lines.get(0).towards));
                }
            } else for (Repo.Stop stop : repo.nearby()) {
                Repo.Stop rail = repo.railBoards.railAt(stop);
                if (rail != null && (visible.contains(stop.id)||visible.contains(rail.id)) && repo.matchesModes(rail)) queries.add(new RailBoards.Query(rail,"",""));
            }
        }
        return queries;
    }

    private void refreshRail() {
        if (!active || content == null || !OfflineTimetable.online(this)) { stopRailRequest();return; }
        List<RailBoards.Query> visible = railQueries();
        if (railQuery != null && visible.stream().anyMatch(q -> q.key().equals(railQuery.key()))) return;
        stopRailRequest();
        RailBoards.Query next = repo.railBoards.nextQuery(visible,SystemClock.elapsedRealtime(),powerSaver.active);
        if (next == null) return;
        RequestScope scope = new RequestScope();
        railScope = scope;railQuery = next;
        railRequest = railNetwork.submit(() -> {
            try { repo.railBoards.fetch(next,scope); }
            catch (Exception ignored) { /* Published timetable remains available. */ }
            finally { runOnUiThread(() -> {
                if (railScope != scope || scope.isCancelled()) return;
                railScope = null;railRequest = null;railQuery = null;
                if (active && !isFinishing()) queueDepartureRender();
            }); }
        });
    }

    private void refresh(){
        handler.removeCallbacks(gatedRefresh);
        refreshRail();
        if(!active||fetching||screen.equals("more")||screen.equals("transfer")||screen.equals("file-import")||screen.equals("alerts"))return;
        if(!OfflineTimetable.online(this))return;
        repo.syncDepartureCity();long readyAt=repo.nextFetchElapsed;
        if(powerSaver.active&&lastDepartureAttempt>=0)readyAt=Math.max(readyAt,lastDepartureAttempt+powerSaver.departureInterval());
        long wait=readyAt-SystemClock.elapsedRealtime();if(wait>0){handler.postDelayed(gatedRefresh,wait);return;}
        if(screen.equals("approach")&&(approach==null||approach.optBoolean("available")||approach.optBoolean("retryable"))){refreshApproach();return;}
        List<Repo.Stop> stops=new ArrayList<>(targets());Set<String> visible=StationViewport.visible(content,scroll,dp(8));List<Repo.Stop> regional=repo.regionalRequestStops(stops,visible);List<String> ids=repo.requestIds(stops,view.equals("fav")||screen.equals("detail")||screen.equals("journey")||screen.equals("journey-options"),visible);if(ids.isEmpty()&&regional.isEmpty())return;
        RequestScope session=requests;fetching=true;lastDepartureAttempt=SystemClock.elapsedRealtime();departureRequest=network.submit(()->{
            try{if(!session.isCancelled())repo.fetchDepartures(stops,ids,regional,session);}catch(Exception ignored){}finally{runOnUiThread(()->{
                if(requests==session&&!session.isCancelled()){
                    fetching=false;
                    if(active&&!isFinishing()){
                        queueDepartureRender();
                        refresh();
                    }
                }
            });}
        });
    }
    private void queueDepartureRender(){handler.removeCallbacks(drawDepartures);handler.post(drawDepartures);}

    void renderContent(){
        handler.removeCallbacks(drawDepartures);
        if(ringDialog!=null&&ringDialog.isShowing()){
            updateFullScreenDepartures();
            return;
        }
        repo.expireMemoryLocation();
        monitorRows=Collections.emptyList();
        boolean offline=!OfflineTimetable.online(this);
        TextView cityTitle=root==null?null:root.findViewWithTag("main-title");
        if (cityTitle!=null) cityTitle.setText((showingCommuter()?"Foama":CityProfiles.name(repo.cities.current()))+(offline?" · offline":""));
        if(screen.equals("transfer")){content.removeAllViews();renderTransfer();return;}
        if(content==null)return;
        if(screen.equals("file-import")){content.removeAllViews();renderFileImport();return;}
        if(screen.equals("more")){if(content.getChildCount()==0)renderMore();return;}
        if (!(screen.equals("home") || screen.equals("detail"))) stopRailRequest();
        int y=scroll.getScrollY();content.removeAllViews();
        List<Repo.Stop> stops = targets();
        String currentError=repo.currentError(stops);
        if(!currentError.isEmpty())status.setText(currentError+" · gespeicherter Stand");
        else status.setText("");
        boolean usesViennaSchedule = screen.equals("home") && !showingCommuter() && repo.cities.current().equals("wien") || stops.stream().anyMatch(stop -> stop.provider.equals("wl"));
        if (usesViennaSchedule && offline && repo.timetable.current(System.currentTimeMillis())==null)
            status.setText(repo.timetable.status(System.currentTimeMillis()));
        status.setVisibility(status.getText().length()==0?View.GONE:View.VISIBLE);
        if(!batteryMessage.isEmpty()){status.setText(status.getText().length()==0?batteryMessage:status.getText()+"\n"+batteryMessage);status.setVisibility(View.VISIBLE);}
        if (screen.equals("detail") && !detailRoute.isEmpty() && !detailTowards.isEmpty()) status.setVisibility(View.GONE);
        if(screen.equals("home")){if(view.equals("fav"))favoriteSwitcher();else transportShortcut();if(powerSaver.percent>=0&&powerSaver.percent<20&&!powerSaver.enabled)fullButton(content,"Akku sparen?",()->{screen="more";section("battery");renderLayout();});}
        if(screen.equals("approach"))renderApproach();else if(screen.equals("alerts"))renderAlerts();else if(screen.equals("journey-options"))renderJourneyOptions();else if(screen.equals("journey"))renderJourney();else if(screen.equals("detail"))renderDetail();else if(view.equals("fav"))renderFavorites();else renderNear();
        restoreScroll(openingPage?pendingReadingPosition:y);
        if (active) scroll.post(this::refreshRail);
    }
    private void restoreScroll(int y){int revision=++scrollRevision;scrollRestoreY=y;scroll.requestLayout();scroll.post(()->{if(revision!=scrollRevision||scroll.isLayoutRequested())return;scroll.scrollTo(0,y);scrollRestoreY=-1;openingPage=false;});}
    private LinearLayout placeholder(String heading,String explanation){LinearLayout c=card(content);c.addView(text(heading,16,WHITE,true));space(c,6);c.addView(text(explanation,12,MUTED,false));return c;}
    private void renderNear(){
        if(!repo.hasUsableLocation()){
            space(content,5);centered(content,"Was fährt in der Nähe?",17,WHITE,true);space(content,8);
            centered(content,locationMessage.isEmpty()?hasLocationPermission()?"Noch kein Standort verfügbar.":"Standort für die Nähe freigeben.":locationMessage,12,MUTED,false);space(content,13);
            fullButton(content,hasLocationPermission()?"Erneut versuchen":"Standort aktivieren","primary",()->startLocation(true));
            if(hasLocationPermission()||locationDenied)fullButton(content,hasLocationPermission()?"Standorteinstellungen":"App-Freigabe öffnen","quiet",()->openLocationSettings());return;
        }
        if(!repo.reliableLocation()){
            String label;
            if(repo.manualLocation)label="Nähe zur Stadtmitte";
            else if(repo.moving())label="In Bewegung";
            else if(System.currentTimeMillis()-repo.currentLocation.getTime()>WearPolicy.FRESH_MS)label="Letzter Standort";
            else label="Standort ungefähr";
            TextView hint=centered(content,label,12,MUTED,false);
            hint.setContentDescription(label+". Gehzeit ungewiss.");
        }
        List<Repo.Stop> nearby=repo.nearby();
        if (nearby.isEmpty()) {placeholder("Keine passende Station","Suchradius oder Verkehrsmittel anpassen.");return;}
        for (Repo.Stop stop : nearby.subList(0,Math.min(6,nearby.size()))) {
            LinearLayout panel=stationPanel(stop,false);
            List<Repo.Departure> rows=repo.previewDepartures(repo.stationDepartures(stop,false,null));
            for (Repo.Departure row : rows) departureRow(panel,row,stop,false);
            if (rows.isEmpty()) centered(panel,fetching?"Abfahrten laden …":"Keine Abfahrt verfügbar",12,MUTED,false);
        }
    }
    private void connectionCard(Repo.Stop s,List<Repo.Departure> group,boolean showStation){
        connectionCard(content,s,group,false,null);
    }
    private void connectionCard(LinearLayout parent,Repo.Stop s,List<Repo.Departure> group,boolean grouped,Repo.Favorite favorite){
        if(WatchLayout.of(getResources()).stacked){stackedConnection(parent,s,group,grouped,favorite);return;}
        Repo.Departure d=group.get(0);LinearLayout row=horizontal();row.setTag(at.andrew.foamawien.R.id.station_id,s.id);row.setPadding(dp(6),dp(8),dp(6),dp(8));
        row.setBackground(new RippleDrawable(ColorStateList.valueOf(0x4073e0b7),bg(CARD,18),null));
        TextView route=badge(d.route,d.mode,repo.fresh(d));route.setTextSize(12);route.setMinWidth(dp(26));route.setPadding(dp(3),dp(5),dp(3),dp(5));row.addView(route,new LinearLayout.LayoutParams(dp(d.route.length()>3?36:26),-2));
        LinearLayout words=vertical();TextView direction=text(d.towards,12,WHITE,!grouped);direction.setMaxLines(2);direction.setEllipsize(TextUtils.TruncateAt.END);words.addView(direction);
        String reach=repo.feasibility(s,d);int reachColor=reach.contains("Ungewiss")?MUTED:reach.contains("Kaum")?0xffffa39f:reach.contains("Knapp")?AMBER:MINT;
        space(words,3);words.addView(text(reach,12,reachColor,false));
        if(d.notice){space(words,3);words.addView(text("⚠ Hinweis",12,AMBER,false));}
        LinearLayout.LayoutParams middle=new LinearLayout.LayoutParams(0,-2,1);middle.setMarginStart(dp(4));middle.setMarginEnd(dp(4));row.addView(words,middle);
        String mainTime=(repo.fresh(d)?"":"~")+repo.countdown(d)+"′";
        boolean smallRound=false;
        int timeGravity=smallRound?Gravity.CENTER_HORIZONTAL:Gravity.END;
        LinearLayout times=vertical();if(smallRound)times.setPadding(0,0,dp(16),0);TextView first=text(mainTime,mainTime.length()>4?20:mainTime.length()>3?24:28,WHITE,true);first.setGravity(timeGravity);times.addView(first,new LinearLayout.LayoutParams(-1,-2));
        if(group.size()>1){TextView second=text("→ "+repo.countdown(group.get(1))+"′",12,MUTED,false);second.setGravity(timeGravity);times.addView(second,new LinearLayout.LayoutParams(-1,-2));}
        TextView quality=text(repo.quality(d),12,repo.fresh(d)?MUTED:AMBER,false);quality.setGravity(timeGravity);times.addView(quality,new LinearLayout.LayoutParams(-1,-2));row.addView(times,new LinearLayout.LayoutParams(dp(smallRound?64:50),-2));
        parent.addView(row,new LinearLayout.LayoutParams(-1,-2));space(parent,grouped?2:7);
        actionable(row,s.name+", "+d.route+" Richtung "+d.towards+", "+repo.countdown(d)+" Minuten, "+repo.quality(d)+", "+reach+(group.size()>1?", danach "+repo.countdown(group.get(1))+" Minuten":""),()->openConnection(s,favorite==null?d.route:favorite.route,favorite==null?d.towards:favorite.towards,d.mode));
    }
    private void stackedConnection(LinearLayout parent,Repo.Stop stop,List<Repo.Departure> group,boolean grouped,Repo.Favorite favorite){
        Repo.Departure d=group.get(0);LinearLayout panel=vertical();panel.setPadding(dp(8),dp(7),dp(8),dp(8));panel.setTag(at.andrew.foamawien.R.id.station_id,stop.id);panel.setBackground(new RippleDrawable(ColorStateList.valueOf(0x4073e0b7),bg(CARD,18),null));
        LinearLayout heading=horizontal();heading.addView(badge(d.route,d.mode,repo.fresh(d)));TextView minutes=text((repo.fresh(d)?"":"~")+repo.countdown(d)+"′",30,WHITE,true);minutes.setGravity(Gravity.CENTER);minutes.setPadding(0,0,dp(12),0);heading.addView(minutes,new LinearLayout.LayoutParams(0,-2,1));panel.addView(heading);
        space(panel,3);TextView direction=text(d.towards,14,WHITE,true);direction.setMaxLines(3);direction.setEllipsize(TextUtils.TruncateAt.END);panel.addView(direction);
        space(panel,4);String reach=repo.feasibility(stop,d);panel.addView(text((repo.reliableLocation()?"↗ "+Math.max(1,(int)Math.ceil(repo.walkMinutes(stop)))+"′ · ":"")+reach,12,reach.contains("Knapp")?AMBER:reach.contains("Kaum")?0xffffa39f:reach.contains("Ungewiss")?MUTED:MINT,false));
        space(panel,3);panel.addView(text(repo.quality(d)+(group.size()>1?" · danach "+repo.countdown(group.get(1))+"′":"")+(d.notice?" · ⚠ Hinweis":""),12,d.notice?AMBER:MUTED,false));
        parent.addView(panel,new LinearLayout.LayoutParams(-1,-2));space(parent,grouped?3:7);
        actionable(panel,stop.name+", "+d.route+" Richtung "+d.towards+", "+repo.countdown(d)+" Minuten, "+reach+", "+repo.quality(d),()->openConnection(stop,favorite==null?d.route:favorite.route,favorite==null?d.towards:favorite.towards,d.mode));
    }
    private void openMap(Repo.Stop stop){
        Intent intent=new Intent(this,MapActivity.class);if(stop!=null)intent.putExtra("stop",stop.id);
        if(repo.currentLocation!=null&&!repo.manualLocation)intent.putExtra("fix",new Location(repo.currentLocation));startActivity(intent);
    }
    void openApproach(String mode){
        if(detailStop==null||detailRoute.isEmpty()||detailTowards.isEmpty())return;
        resetDepartureScope();detailMode=mode;ApproachCache.Entry cached=approachCache.get(approachKey(),System.currentTimeMillis());approach=cached==null?null:cached.data;approachMessage=cached==null?"":cached.message;screen="approach";renderLayout();refresh();
    }
    private String approachKey(){return ApproachCache.key(detailStop.id,detailRoute,detailTowards,detailMode);}
    private void refreshApproach(){
        if(detailStop==null)return;
        RequestScope session=requests;Repo.Stop stop=detailStop;String route=detailRoute,towards=detailTowards,mode=detailMode;
        String cacheKey=approachKey();
        fetching=true;lastDepartureAttempt=SystemClock.elapsedRealtime();renderContent();
        departureRequest=network.submit(()->{
            JSONObject result=null;String message="";
            try{result=repo.fetchApproach(stop,route,towards,mode,session);}catch(Exception e){if(!session.isCancelled())message="Stationsdaten nicht erreichbar. Abfahrten bleiben verfügbar.";}
            final JSONObject response=result;final String problem=message;
            runOnUiThread(()->{if(requests!=session||session.isCancelled()||!active||!screen.equals("approach")||!cacheKey.equals(approachKey()))return;fetching=false;if(response!=null)approach=response;approachMessage=problem;approachCache.put(cacheKey,approach,problem,System.currentTimeMillis());renderContent();handler.removeCallbacks(gatedRefresh);handler.postDelayed(gatedRefresh,Math.max(1000,repo.nextFetchElapsed-SystemClock.elapsedRealtime()));});
        });
    }
    private void renderApproach(){
        if(detailStop==null)return;
        centered(content,detailRoute+" · "+detailTowards,15,WHITE,true);space(content,4);centered(content,detailStop.name,13,MUTED,false);
        long now=System.currentTimeMillis(),source=approach==null?0:approach.optLong("at"),arrival=approach==null?0:approach.optLong("arrivalAt");
        boolean fresh=source>0&&now-source<=60000&&source<=now+30000&&approachMessage.isEmpty()&&!approach.optBoolean("problem");
        List<List<Repo.Departure>> groups=repo.connections(detailStop,detailRoute,detailTowards,true,detailMode);Repo.Departure first=groups.isEmpty()?null:groups.get(0).get(0);
        String minutes=fresh&&arrival>0?Math.max(0,(int)Math.ceil((arrival-now)/60000.0))+"′":first==null?"—":(repo.fresh(first)?"":"~")+repo.countdown(first)+"′";
        centered(content,minutes,48,WHITE,true);centered(content,fresh&&arrival>0?"Ankunft · ca.":first==null?"Keine aktuelle Prognose":"Abfahrt · "+repo.quality(first),12,MUTED,false);space(content,8);
        int before=WatchLayout.of(getResources()).stopsBefore;boolean visible=approach!=null&&approach.optBoolean("available")&&ApproachView.hasVisibleTracks(approach,before,now);
        if(visible){ApproachView diagram=new ApproachView(this,approach,before,!fresh);content.addView(diagram,new LinearLayout.LayoutParams(-1,dp(108)));space(content,7);}
        String message=!approachMessage.isEmpty()?approachMessage:approach==null?"Stationsdaten laden …":approach.optBoolean("problem")?approach.optString("status"):!fresh&&source>0?"Älterer Stand · warte auf Stationsdaten.":!visible&&approach.optJSONArray("tracks")!=null&&approach.optJSONArray("tracks").length()>0?"Nächstes Fahrzeug noch weiter entfernt.":approach.optString("status");centered(content,message,12,message.contains("Älter")||!approachMessage.isEmpty()||approach!=null&&approach.optBoolean("problem")?AMBER:MINT,false);
        if(!visible&&(approach==null||approach.optBoolean("available"))){
            space(content,5);ProgressBar progress=new ProgressBar(this,null,android.R.attr.progressBarStyleHorizontal);progress.setIndeterminate(false);progress.setMax(4);progress.setProgress(approach==null?0:!fresh?1:Math.max(1,Math.min(4,approach.optInt("progress",2))));progress.setProgressTintList(ColorStateList.valueOf(MINT));progress.setContentDescription(message);content.addView(progress,new LinearLayout.LayoutParams(-1,dp(6)));
            long next=Math.max(0,(repo.nextFetchElapsed-SystemClock.elapsedRealtime()+999)/1000);space(content,5);centered(content,fetching?"Stationsabgleich läuft …":"Nächster Abgleich in "+next+" s",12,MUTED,false);
        }
        space(content,7);centered(content,"Position geschätzt · keine GPS-Ortung der Fahrzeuge",12,MUTED,false);space(content,8);fullButton(content,"Zurück zu Abfahrten","quiet",this::navigateBack);
    }
    private void renderFavorites(){
        if (showingCommuter()) {
            favoriteHeading(repo.commuterBoard==null?"Abfahrtstafeln":repo.commuterBoard.name);
            renderCommuter();
            return;
        }
        if (favoriteRoutes()) {
            favoriteHeading("Meine Routen");
            renderRouteFavorites();
            return;
        }
        favoriteHeading("Meine Stationen");
        if (repo.orderedFavorites().isEmpty()) {
            placeholder(repo.favorites.isEmpty()?"Deine wichtigsten Wege":"Noch keine Favoriten in "+CityProfiles.name(repo.cities.current()),
                "Speichere eine Station oder Linie in den Fahrtdetails als Favorit. Du kannst auch Favoriten aus der PWA übernehmen.");
            return;
        }
        for (Map.Entry<String,List<Repo.Favorite>> entry : repo.favoriteGroups().entrySet()) {
            Repo.Stop stop = repo.findStop(entry.getKey());
            LinearLayout panel = stationPanel(stop,true);
            List<Repo.Departure> rows = repo.previewDepartures(repo.stationDepartures(stop,true,entry.getValue()));
            for (Repo.Departure row : rows) departureRow(panel,row,stop,false);
            if (rows.isEmpty()) {
                Repo.Favorite saved = entry.getValue().size()==1 ? entry.getValue().get(0) : null;
                if (saved != null && !saved.route.isEmpty()) favoriteShortcut(panel,saved);
                centered(panel,fetching?"Abfahrten laden …":"Keine Abfahrt verfügbar",12,MUTED,false);
            }
        }
    }

    private void favoriteHeading(String title) {
        TextView heading=centered(content,title,15,WHITE,true);
        heading.setTag("favorite-heading");
        heading.setMaxLines(2);
        heading.setEllipsize(TextUtils.TruncateAt.END);
        heading.setAccessibilityHeading(true);
        space(content,6);
    }

    private void renderCommuter() {
        CommuterBoard board = repo.commuterBoard;
        if (board==null) {
            centered(content,"Lege eine Tafel in der PWA an. Importiere sie unter Einstellungen → Favoriten.",12,MUTED,false);
            return;
        }
        List<Repo.Departure> departures=board.departures(repo);
        List<Repo.Departure> rings=commuterStyle==DepartureStyle.RINGS?ringCandidates(departures,false):Collections.emptyList();
        renderRings(rings,true,null);
        List<Repo.Departure> next=new ArrayList<>(departures);
        next.removeAll(rings);
        if (departures.isEmpty()) {
            placeholder(fetching?"Abfahrten laden …":"Keine Abfahrt verfügbar","Die Liste verwendet die Halte und Filter deiner Tafel.");
        } else if (!next.isEmpty()) {
            LinearLayout list=card(content);
            list.setTag("commuter-departures");
            list.setPadding(dp(6),dp(3),dp(6),dp(5));
            for (Repo.Departure row : next) departureRow(list,row,null,false,true);
        }
    }

    private void favoriteShortcut(LinearLayout parent, Repo.Favorite favorite) {
        String label = favorite.route+(favorite.towards.isEmpty()?"":" · "+favorite.towards);
        fullButton(parent,label,"quiet",() -> {
            Repo.Stop stop = repo.findStop(favorite.stopId), rail = repo.railBoards.railAt(stop);
            if (rail != null && RailBoards.localTrain(favorite.mode.isEmpty()?Repo.railMode(favorite.route):favorite.mode)) stop = rail;
            openConnection(stop,favorite.route,favorite.towards,favorite.mode);
        });
    }

    private void favoriteAction(Repo.Stop stop,String route,String towards) {
        String mode = route.isEmpty()?"":detailMode;
        Repo.Stop target = stop;
        if (route.isEmpty()) {
            for (Repo.Favorite favorite : repo.favoriteGroups().getOrDefault(stop.id,Collections.emptyList())) {
                if (favorite.route.isEmpty()) { target = repo.findStop(favorite.stopId);break; }
            }
        }
        Repo.Stop chosen = target;
        boolean saved = repo.hasFavorite(chosen,route,towards,mode);
        fullButton(content,saved?"Favorit entfernen":"☆ Als Favorit speichern",saved?"danger":"primary",
            () -> {repo.toggleFavorite(chosen,route,towards,mode);renderContent();});
    }
    private JSONObject currentJourney(){return JourneyStore.variant(repo.journeys.get(journeyId),journeyVariant);}
    private int optionBranch(JSONObject bundle,int index){JSONObject option=JourneyStore.variant(bundle,index);int common=JourneyStore.commonBoardings(currentJourney(),option);if(index==journeyVariant){common=Integer.MAX_VALUE;for(int j=0;j<JourneyStore.variantCount(bundle);j++)if(j!=index)common=Math.min(common,JourneyStore.commonBoardings(option,JourneyStore.variant(bundle,j)));if(common==Integer.MAX_VALUE)common=journeyBoarding;}return Math.min(common,Math.max(0,JourneyStore.boardings(option).size()-1));}
    private List<Repo.Stop> journeyOptionTargets(){ArrayList<Repo.Stop> out=new ArrayList<>();JSONObject bundle=repo.journeys.get(journeyId),current=currentJourney();for(int i=0;i<JourneyStore.variantCount(bundle);i++){JSONObject option=JourneyStore.variant(bundle,i);List<JSONObject> legs=JourneyStore.boardings(option);if(!legs.isEmpty()){int branch=optionBranch(bundle,i);Repo.Stop stop=repo.findStop(legs.get(branch).optJSONObject("from").optString("stopId"));if(stop!=null&&!out.contains(stop))out.add(stop);}}return out;}
    private void chooseJourneyVariant(int index){JSONObject option=JourneyStore.variant(repo.journeys.get(journeyId),index);int branch=optionBranch(repo.journeys.get(journeyId),index);journeyVariant=index;journeyBoarding=Math.min(branch,Math.max(0,JourneyStore.boardings(option).size()-1));resetDepartureScope();screen="journey";renderLayout();refresh();}
    private void renderJourneyOptions(){
        JSONObject bundle=repo.journeys.get(journeyId);if(bundle==null){returnHome();return;}centered(content,"Alternative Wege",17,WHITE,true);space(content,6);centered(content,"Aus deiner Planung · aktuelle Linienzeiten",12,MUTED,false);space(content,7);
        for(int i=0;i<JourneyStore.variantCount(bundle);i++){final int choice=i;JSONObject option=JourneyStore.variant(bundle,i);List<JSONObject> legs=JourneyStore.boardings(option);LinearLayout panel=card(content);panel.addView(text((i==journeyVariant?"✓ ":"")+(i==0?"Hauptroute":"Alternative "+i),12,MINT,true));space(panel,5);
            if(!legs.isEmpty()){int branch=optionBranch(bundle,i);JSONObject leg=legs.get(branch),from=leg.optJSONObject("from");Repo.Stop stop=repo.findStop(from.optString("stopId"));if(stop!=null)panel.setTag(at.andrew.foamawien.R.id.station_id,stop.id);panel.addView(text(stop==null?from.optString("name"):stop.name,14,WHITE,true));space(panel,5);List<Repo.Departure> rows=JourneyStore.departures(leg,repo);LinearLayout line=horizontal();line.addView(badge(leg.optString("route"),leg.optString("mode"),!rows.isEmpty()));TextView time=departureNumber(rows.isEmpty()?"—":repo.countdown(rows.get(0))+"′",28);time.setGravity(Gravity.END);line.addView(time,new LinearLayout.LayoutParams(0,-2,1));panel.addView(line);space(panel,4);panel.addView(text("→ "+leg.optString("towards"),12,MUTED,false));}
            else panel.addView(text("Zu Fuß",14,WHITE,true));panel.setMinimumHeight(dp(64));actionable(panel,"Diesen Weg wählen",()->chooseJourneyVariant(choice));
        }fullButton(content,"Zur Route","quiet",this::navigateBack);
    }
    private List<Repo.Stop> journeyTargets(){
        ArrayList<Repo.Stop> out=new ArrayList<>();List<JSONObject> legs=JourneyStore.boardings(currentJourney());
        for(int i=Math.max(0,journeyBoarding);i<Math.min(legs.size(),journeyBoarding+2);i++){Repo.Stop stop=repo.findStop(legs.get(i).optJSONObject("from").optString("stopId"));if(stop!=null&&!out.contains(stop))out.add(stop);}return out;
    }
    private void renderRouteFavorites(){
        if (repo.cityJourneys().length()==0) {
            placeholder(repo.journeys.all().length()==0?"Noch keine Routen":"Noch keine Routen in "+CityProfiles.name(repo.cities.current()),
                "Speichere eine Route in der PWA und importiere sie unter Einstellungen → Favoriten.");
        } else renderJourneyCards();
    }
    private void renderJourneyCards(){
        JSONArray journeys=repo.cityJourneys();
        for(int i=0;i<journeys.length();i++){
            JSONObject journey=journeys.optJSONObject(i);List<JSONObject> legs=JourneyStore.boardings(journey);LinearLayout panel=card(content);panel.addView(text(journey.optString("name"),15,WHITE,true));if(JourneyStore.variantCount(journey)>1){space(panel,3);panel.addView(text((JourneyStore.variantCount(journey)-1)+" alternative Wege",12,MINT,false));}
            if(!legs.isEmpty()){JSONObject leg=legs.get(0);JSONObject from=leg.optJSONObject("from"),last=legs.get(legs.size()-1).optJSONObject("to");Repo.Stop stop=repo.findStop(from.optString("stopId"));if(stop!=null)panel.setTag(at.andrew.foamawien.R.id.station_id,stop.id);space(panel,5);panel.addView(text(from.optString("name")+" → "+last.optString("name"),12,MUTED,false));space(panel,7);LinearLayout row=horizontal();row.addView(badge(leg.optString("route"),leg.optString("mode"),!JourneyStore.departures(leg,repo).isEmpty()));List<Repo.Departure> departures=JourneyStore.departures(leg,repo);TextView time=departureNumber(departures.isEmpty()?"—":repo.countdown(departures.get(0))+"′",28);time.setGravity(Gravity.END);row.addView(time,new LinearLayout.LayoutParams(0,-2,1));panel.addView(row);space(panel,3);panel.addView(text(departures.isEmpty()?"Keine aktuelle Abfahrt bestätigt":repo.quality(departures.get(0)),12,MUTED,false));}
            panel.setMinimumHeight(dp(70));actionable(panel,"Route "+journey.optString("name")+" öffnen",()->openJourney(journey.optString("id")));
        }
        space(content,6);
    }
    private void changeJourneyBoarding(int index){journeyBoarding=Math.max(0,index);resetDepartureScope();renderLayout();refresh();}
    private void renderJourney(){
        JSONObject journey=currentJourney();if(journey==null){placeholder("Route nicht mehr gespeichert","Die Route wurde entfernt. Weitere Wege kannst du aus der PWA per QR übertragen.");fullButton(content,"Zurück","quiet",this::navigateBack);return;}
        List<JSONObject> legs=JourneyStore.boardings(journey);TextView title=text(journey.optString("name"),17,WHITE,true);title.setMaxLines(3);title.setEllipsize(TextUtils.TruncateAt.END);title.setGravity(Gravity.CENTER);title.setContentDescription(journey.optString("name"));content.addView(title);space(content,6);centered(content,"Route · aktuelle Linienzeiten",12,MINT,false);space(content,8);
        if(legs.isEmpty()){placeholder("Keine Linienabschnitte","Dieser gespeicherte Weg führt zu Fuß ans Ziel.");}
        journeyBoarding=Math.min(Math.max(0,journeyBoarding),Math.max(0,legs.size()-1));
        for(int i=journeyBoarding;i<Math.min(legs.size(),journeyBoarding+1);i++){
            JSONObject leg=legs.get(i),from=leg.optJSONObject("from"),to=leg.optJSONObject("to");Repo.Stop stop=repo.findStop(from.optString("stopId"));LinearLayout panel=card(content);if(stop!=null)panel.setTag(at.andrew.foamawien.R.id.station_id,stop.id);
            panel.addView(text(i==journeyBoarding?"Einstieg "+(i+1)+" von "+legs.size():"Danach umsteigen",12,MINT,true));space(panel,6);panel.addView(text(from.optString("name"),15,WHITE,true));space(panel,8);
            List<Repo.Departure> departures=JourneyStore.departures(leg,repo);LinearLayout row=horizontal();row.addView(badge(leg.optString("route"),leg.optString("mode"),!departures.isEmpty()));TextView time=departureNumber(departures.isEmpty()?"—":repo.countdown(departures.get(0))+"′",i==journeyBoarding?38:28);time.setGravity(Gravity.END);row.addView(time,new LinearLayout.LayoutParams(0,-2,1));panel.addView(row);space(panel,6);panel.addView(text("→ "+leg.optString("towards",to.optString("name")),12,WHITE,false));space(panel,5);
            if(stop!=null){final int stage=i;final String towards=departures.isEmpty()?leg.optString("towards").replaceFirst("(?i)^Wien\\s+",""):departures.get(0).towards;row.setMinimumHeight(dp(48));actionable(row,"Abfahrten "+stop.name+", "+leg.optString("route")+" Richtung "+towards,()->{journeyBoarding=stage;openConnection(stop,leg.optString("route"),towards);});}
            panel.addView(text(departures.isEmpty()?"Keine aktuelle Abfahrt bestätigt":repo.quality(departures.get(0))+(departures.size()>1?" · danach "+repo.countdown(departures.get(1))+"′":""),12,MUTED,false));space(panel,7);panel.addView(text("Aussteigen: "+to.optString("name"),12,MUTED,false));
            if(stop!=null){space(panel,6);fullButton(panel,"Alle Abfahrten",()->openConnection(stop,"",""));}
            if(i==journeyBoarding&&stop!=null&&journey.optJSONObject("from").optString("kind").equals("current")&&repo.reliableLocation()){space(panel,5);panel.addView(text("ca. "+Math.max(1,(int)Math.ceil(repo.walkMinutes(stop)))+" Min. bis zur Station · geschätzt",12,MUTED,false));}
        }
        if(journeyBoarding+1<legs.size()){JSONObject next=legs.get(journeyBoarding+1);LinearLayout after=card(content);after.addView(text("Danach umsteigen",12,MINT,true));space(after,4);after.addView(text(next.optString("route")+" · "+next.optJSONObject("from").optString("name"),14,WHITE,true));space(after,4);after.addView(text("→ "+next.optJSONObject("to").optString("name"),12,MUTED,false));List<Repo.Departure> nextTimes=JourneyStore.departures(next,repo);if(!nextTimes.isEmpty()){space(after,4);after.addView(text(repo.countdown(nextTimes.get(0))+"′",24,WHITE,true));after.addView(text(repo.quality(nextTimes.get(0))+" · aktuelle Linienzeit",12,MUTED,false));}final int nextIndex=journeyBoarding+1;Repo.Stop nextStop=repo.findStop(next.optJSONObject("from").optString("stopId"));actionable(after,"Nächsten Einstieg anzeigen",()->{journeyBoarding=nextIndex;if(nextStop!=null)openConnection(nextStop,next.optString("route"),nextTimes.isEmpty()?next.optString("towards"):nextTimes.get(0).towards,next.optString("mode"));else changeJourneyBoarding(nextIndex);});}
        if(journeyBoarding+1<legs.size())fullButton(content,"Weiter zum Umstieg","primary",()->changeJourneyBoarding(journeyBoarding+1));if(journeyBoarding>0)fullButton(content,"Vorheriger Einstieg","quiet",()->changeJourneyBoarding(journeyBoarding-1));
        if(legs.size()>2){space(content,4);centered(content,"Weitere Einstiege",12,MUTED,false);for(int i=0;i<legs.size();i++){final int index=i;JSONObject leg=legs.get(i);fullButton(content,(i+1)+" · "+leg.optString("route")+" · "+leg.optJSONObject("from").optString("name"),()->changeJourneyBoarding(index));}}
        if(JourneyStore.variantCount(repo.journeys.get(journeyId))>1){space(content,6);fullButton(content,"Alternative Wege ("+(JourneyStore.variantCount(repo.journeys.get(journeyId))-1)+")",()->{resetDepartureScope();screen="journey-options";renderLayout();refresh();});}space(content,8);centered(content,"Ziel: "+journey.optJSONObject("to").optString("name"),12,WHITE,true);space(content,7);centered(content,"Linienzeiten sind keine bestätigte Fahrt oder Anschlusszusage. Route bei Änderungen in der PWA neu planen.",12,MUTED,false);space(content,8);
        fullButton(content,"Route entfernen","danger",()->new AlertDialog.Builder(this).setTitle("Route entfernen?").setMessage("Nur auf dieser Uhr. Die Route auf deinem Handy bleibt erhalten.").setNegativeButton("Behalten",null).setPositiveButton("Entfernen",(dialog,which)->{repo.journeys.remove(journeyId);push.favoritesChanged();returnHome();}).show());fullButton(content,"Zurück","quiet",this::navigateBack);
    }
    private List<List<Repo.Departure>> detailGroups(){
        if(detailRoute.isEmpty())return Collections.emptyList();
        List<List<Repo.Departure>> groups=repo.connections(detailStop,detailRoute,detailFromJourney?"":detailTowards,true,detailMode);
        if(detailFromJourney&&!detailTowards.isEmpty())groups.removeIf(group->group.isEmpty()||!JourneyStore.directionMatches(detailTowards,group.get(0).towards));
        return groups;
    }

    private List<Repo.Departure> detailRingRows(Repo.Stop station,List<List<Repo.Departure>> groups){
        if(detailRoute.isEmpty()||!detailTowards.isEmpty()&&stationMonitorActive())return repo.stationDepartures(station,true,null);
        if(!detailTowards.isEmpty())return groups.isEmpty()?Collections.emptyList():groups.get(0);
        return groups.stream().flatMap(List::stream).sorted(Comparator.comparingLong(d->d.when)).collect(java.util.stream.Collectors.toList());
    }

    private void renderDetail(){
        if(detailStop==null){screen="home";renderLayout();return;}
        Repo.Stop s=detailStop;List<List<Repo.Departure>> groups=detailGroups();
        if(detailFromJourney&&!detailTowards.isEmpty()&&!groups.isEmpty())detailTowards=groups.get(0).get(0).towards;
        if(detailRoute.isEmpty()||detailTowards.isEmpty()){
            Repo.Stop station = repo.railBoards.representative(s);
            centered(content,station.name,17,WHITE,true);
            space(content,8);
            List<Repo.Departure> rows=detailRingRows(station,groups);
            List<Repo.Departure> rings=stationRingCandidates(station,rows);
            renderRings(rings,false,station);
            if(!rings.isEmpty()){
                Set<String> ringKeys=new HashSet<>();
                for(Repo.Departure row:rings)ringKeys.add(row.key());
                rows=rows.stream().filter(row -> !ringKeys.contains(row.key())).collect(java.util.stream.Collectors.toList());
            }
            if (rows.isEmpty()&&rings.isEmpty()) centered(content,"Keine Abfahrt verfügbar",13,MUTED,false);
            LinearLayout panel = card(content);
            panel.setVisibility(rows.isEmpty()?View.GONE:View.VISIBLE);
            for (Repo.Departure departure : rows.subList(0,Math.min(16,rows.size()))) departureRow(panel,departure,station,true);
            List<Repo.Favorite> saved=repo.favoritesAt(station);
            if (saved.stream().anyMatch(f -> !f.route.isEmpty())) {
                centered(content,"Gespeicherte Verbindungen",12,MUTED,true);
                for (Repo.Favorite favorite : saved) if (!favorite.route.isEmpty()) favoriteShortcut(content,favorite);
            }
            favoriteAction(station,"","");fullButton(content,"Station auf Karte",()->openMap(station));
        }else{
            Repo.Stop station=repo.railBoards.representative(s);
            TextView stationName=centered(content,station.name,15,WHITE,true);
            stationName.setMaxLines(2);stationName.setEllipsize(TextUtils.TruncateAt.END);space(content,4);
            String mode=groups.isEmpty()?(detailMode.isEmpty()?s.routeModes.getOrDefault(detailRoute,Repo.inferMode("",detailRoute)):detailMode):groups.get(0).get(0).mode;
            LinearLayout heading=horizontal();heading.setGravity(Gravity.CENTER);
            heading.addView(badge(detailRoute,mode,!groups.isEmpty()));
            TextView direction=text(detailTowards,15,WHITE,true);
            direction.setMaxLines(2);direction.setEllipsize(TextUtils.TruncateAt.END);
            direction.setMaxWidth(dp(WatchLayout.of(getResources()).width<210?100:123));
            LinearLayout.LayoutParams directionSpace=new LinearLayout.LayoutParams(-2,-2);
            directionSpace.setMarginStart(dp(7));heading.addView(direction,directionSpace);
            content.addView(heading);space(content,3);
            List<Repo.Departure> g=groups.isEmpty()?Collections.emptyList():groups.get(0);
            Repo.Departure d = selectedTrip == null ? (g.isEmpty()?null:g.get(0)) : g.stream().filter(this::sameSelectedTrip).findFirst().orElse(null);
            String value = d == null || d.cancelled ? "—"
                : (repo.quality(d).equals("ÄLTER")?"~":"")+repo.countdown(d)+"′";
            addDetailCountdown(d,value);
            if (d != null) {
                space(content,3);
                long clockTime=d.cancelled?d.scheduled:d.when;
                if (clockTime>0) {
                    String time=clock(clockTime);
                    TextView departureClock=centered(content,d.cancelled?"Plan "+time:time,14,MUTED,false);
                    departureClock.setTag("departure-clock");
                    departureClock.setContentDescription((d.cancelled?"Planzeit ":"Abfahrt um ")+time);
                    if (detailStyle==DepartureStyle.BOARD) departureClock.setTypeface(android.graphics.Typeface.MONOSPACE);
                }
                addDepartureQuality(d);
                String platform=d.platform.isEmpty()?"":(RailBoards.isRail(s)?"Gleis ":"Steig ")+d.platform;
                boolean tight=!d.cancelled && repo.feasibility(s,d).contains("Knapp");
                if (!platform.isEmpty() || tight) {
                    space(content,4);
                    centered(content,platform+(tight?(platform.isEmpty()?"":" · ")+"Knapp":""),13,tight?AMBER:MUTED,true);
                }
                if (detailStyle!=DepartureStyle.RINGS && selectedTrip==null && g.size()>1)
                    centered(content,"danach "+repo.countdown(g.get(1))+" Min.",12,MUTED,false);
                if (!d.cancelled && d.scheduled > 0 && repo.fresh(d)) {
                    long delta = Math.round((d.when-d.scheduled)/60_000d);
                    if (delta != 0) centered(content,"Plan "+clock(d.scheduled)+" · "+(delta>0?"+":"")+delta+" Min.",12,AMBER,false);
                }
                if (!d.cancelled && !d.nextStop.isEmpty()) {
                    space(content,4);centered(content,"Nächster Halt",12,MUTED,false);centered(content,d.nextStop,14,WHITE,true);
                }
                if (d.notice) {space(content,7);content.addView(text("⚠ Betriebsmeldung. Details in der Smartphone-PWA.",12,AMBER,false));}
            } else centered(content,selectedTrip!=null && selectedTrip.when<System.currentTimeMillis()
                ?"Diese Abfahrt liegt zurück":"Keine aktuelle Abfahrt",12,MUTED,false);
            if(detailStyle==DepartureStyle.RINGS){
                List<Repo.Departure> rings=stationRingCandidates(station,detailRingRows(station,groups));
                if(!rings.isEmpty()){
                    space(content,8);
                    centered(content,"Nächste Abfahrten",13,WHITE,true);
                    space(content,4);
                    renderRings(rings,false,detailParentStation);
                }
            }
            if (status.length()>0) {space(content,6);centered(content,status.getText().toString(),12,AMBER,false);}
            if(repo.reliableLocation()){space(content,7);centered(content,"ca. "+Math.max(1,(int)Math.ceil(repo.walkMinutes(s)))+" Min. Fußweg · Schätzung",12,MUTED,false);centered(content,repo.prefs.getInt("buffer",1)+" Min. Reserve berücksichtigt",12,MUTED,false);}
            space(content,12);if(s.provider.equals("wl")&&Arrays.asList("metro","tram","bus").contains(mode))fullButton(content,"Fahrzeuge im Anflug",()->openApproach(mode));fullButton(content,"Station auf Karte",()->openMap(s));favoriteAction(s,detailRoute,detailTowards);fullButton(content,"Alle Abfahrten der Station",()->{detailFromStationFavorites=false;openConnection(s,"","");});
        }
        fullButton(content,"Zurück","quiet",this::navigateBack);
    }

    private boolean sameSelectedTrip(Repo.Departure candidate) {
        long selectedTime = selectedTrip.scheduled > 0 ? selectedTrip.scheduled : selectedTrip.when;
        long candidateTime = candidate.scheduled > 0 ? candidate.scheduled : candidate.when;
        return selectedTime == candidateTime && (selectedTrip.trainService.isEmpty()
            || selectedTrip.trainService.equals(candidate.trainService)) &&
            (selectedTrip.rbl.isEmpty()||candidate.rbl.isEmpty()||selectedTrip.rbl.equals(candidate.rbl));
    }
    private static String clock(long at) { return CLOCK.format(java.time.Instant.ofEpochMilli(at)); }
    private void section(String value){if(!value.equals("about"))cancelUpdate();settingsSection=value;openingPage=true;scrollRevision++;content.removeAllViews();renderMore();restoreScroll(0);if(value.equals("push")&&active)push.retry();}
    private void pushButton(String label,String style,boolean enabled,Runnable action){Button b=button(label,style);b.setEnabled(enabled);b.setAlpha(enabled?1:.45f);content.addView(b,new LinearLayout.LayoutParams(-1,-2));b.setOnClickListener(v->action.run());space(content,7);}
    private void renderPush(){
        LinearLayout summary=card(content);summary.setPadding(dp(9),dp(8),dp(9),dp(8));
        boolean live=push.enabled()&&push.ready()&&push.hasPermission();
        centered(summary,push.busy()?"Wird geprüft …":live?"Push aktiviert":push.enabled()?"Verbindung prüfen":push.ready()?"Push ausgeschaltet":"Einrichtung offen",13,live?MINT:MUTED,true);
        menuRow("Störungen","Aktuelle Meldungen","≡",()->openAlerts("push"));
        menuRow("Push","Ein/Aus & Test","◉",()->section("push-delivery"));
        menuRow("Auswahl",push.scope().equals("all")?"Alle Linien":"Meine Favoriten","≋",()->section("push-filters"));
        menuRow("Infos","Datenschutz & Handy","ⓘ",()->section("push-info"));
    }
    private void renderPushDelivery(){
        centered(content,push.busy()?"Verbindung wird geprüft …":push.status(),12,MUTED,false);space(content,12);
        if(push.enabled()){
            pushButton("Test senden","secondary",!push.busy()&&push.ready()&&push.hasPermission(),push::test);
            fullButton(content,"Deaktivieren","danger",push::disable);
        }else pushButton("Aktivieren",push.ready()?"primary":"secondary",push.ready()&&!push.busy(),push::enable);
        pushButton("Verbindung prüfen","secondary",!push.busy(),push::retry);
        if(!push.hasPermission())fullButton(content,"Uhr-Freigabe",()->startActivity(new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE,getPackageName())));
        space(content,5);centered(content,"Direkte Hinweise auf dieser Uhr. Aktivierung nur nach deiner Zustimmung.",12,MUTED,false);
    }
    private void renderPushFilters(){
        centered(content,"Benachrichtigen für",12,MUTED,false);space(content,7);
        for(String value:new String[]{"favorites","all"})pushButton((push.scope().equals(value)?"✓ ":"")+(value.equals("favorites")?"Meine Favoriten":"Alle Linien"),push.scope().equals(value)?"selected":"secondary",!push.busy(),()->push.select("scope",value));
        centered(content,"Meine Favoriten umfasst Haltestellen, Linien und gespeicherte A-nach-B-Wege mit Alternativen.",12,MUTED,false);
        space(content,5);centered(content,"Ruhezeit",12,MUTED,false);space(content,7);
        pushButton((push.quiet()?"✓ ":"○ ")+"Nachtruhe",push.quiet()?"selected":"secondary",!push.busy(),()->push.toggle("quiet"));
        centered(content,"22 bis 7 Uhr · Wiener Zeit",12,MUTED,false);space(content,13);
    }
    private void renderPushInfo(){
        infoCard("Deine Daten","Geräteadresse und ausgewählte Linien/Stationen werden für Push verschlüsselt gespeichert. Kein GPS und kein App-Konto.");
        infoCard("Zustellung","Google (Firebase) verarbeitet die technische Gerätekennung und den Nachrichtentext.");
        infoCard("Abmelden","Deaktivieren entfernt die Freigabe. Ohne Erneuerung läuft sie nach spätestens 90 Tagen ab.");
        infoCard("Handy-Spiegelung","Hinweise vom Handy lassen sich getrennt in der Begleit-App deiner Uhr steuern.");
    }
    private void infoCard(String title,String description){LinearLayout panel=card(content);panel.addView(text(title,13,WHITE,true));space(panel,5);panel.addView(text(description,12,MUTED,false));}
    private void renderAlerts(){
        status.setVisibility(View.GONE);
        centered(content,"Störungen",17,WHITE,true).setAccessibilityHeading(true);
        long now=System.currentTimeMillis();
        boolean current=disruptions!=null&&disruptions.usable(now);
        centered(content,"Wiener Linien"+(current?" · Stand "+clock(disruptions.checkedAt):""),12,MUTED,false);
        space(content,8);
        if(alertsScope!=null)centered(content,"Meldungen werden geladen …",12,MUTED,false);
        else if(alertsUnavailable)centered(content,"Meldungen konnten gerade nicht aktualisiert werden.",12,AMBER,false);
        if(alertsScope==null)fullButton(content,alertsUnavailable?"Erneut versuchen":"Aktualisieren","quiet",()->refreshDisruptions(true));
        if(current){
            List<DisruptionFeed.Notice> operating=disruptions.current(false,now);
            List<DisruptionFeed.Notice> equipment=disruptions.current(true,now);
            if(operating.isEmpty()&&!alertsUnavailable&&alertsScope==null)
                centered(content,"Keine aktuellen Betriebsstörungen gemeldet.",13,WHITE,true);
            for(DisruptionFeed.Notice notice:operating)renderNotice(notice);
            if(!equipment.isEmpty()){
                fullButton(content,(equipmentExpanded?"Aufzüge ausblenden":"Aufzüge & Rolltreppen")+" ("+equipment.size()+")","quiet",
                    ()->{equipmentExpanded=!equipmentExpanded;renderContent();});
                if(equipmentExpanded)for(DisruptionFeed.Notice notice:equipment)renderNotice(notice);
            }
        }
        if(!push.ready()&&!push.enabled())infoCard("Push am Handy","In Foama unter Einstellungen → Störungsbenachrichtigungen aktivieren.");
        fullButton(content,"Zurück","quiet",this::navigateBack);
    }
    private void renderNotice(DisruptionFeed.Notice notice){
        LinearLayout panel=card(content);
        if(!notice.lines.isEmpty()){panel.addView(text(notice.lines,12,MINT,true));space(panel,4);}
        panel.addView(text(notice.title,14,WHITE,true));
        if(!notice.description.isEmpty()&&!notice.description.equals(notice.title)){
            space(panel,5);
            panel.addView(text(notice.description,12,MUTED,false));
        }
    }
    private void renderDepartureStyles(boolean commuter) {
        String scope=commuter?"Abfahrtstafeln":"Stations- & Fahrtdetails";
        TextView title=centered(content,scope,14,WHITE,true);
        title.setAccessibilityHeading(true);space(content,6);
        centered(content,commuter?"Mehrere Halte":"Geöffneter Halt",12,MUTED,false);
        space(content,6);
        WatchLayout layout=WatchLayout.of(getResources());
        int available=getResources().getDisplayMetrics().widthPixels-root.getPaddingLeft()-root.getPaddingRight();
        boolean stacked=available<dp(150) || getResources().getConfiguration().fontScale>1.45f;
        int classicWidth=Math.min(Math.round(available*.40f),available-dp(96));
        LinearLayout choices=stacked?vertical():horizontal();
        choices.setTag(commuter?"commuter-departure-style-picker":"detail-departure-style-picker");
        for (DepartureStyle style : DepartureStyle.values()) {
            boolean activeStyle=(commuter?commuterStyle:detailStyle)==style;
            Button option=button(style.label,activeStyle?"selected":"secondary");
            option.setSelected(activeStyle);
            option.setContentDescription(scope+", "+style.label);
            option.setPadding(dp(1),dp(5),dp(1),dp(5));
            option.setIncludeFontPadding(false);
            option.setSingleLine(true);
            option.setHorizontallyScrolling(false);
            if(layout.largeText&&!stacked)option.setTextSize(11);
            LinearLayout.LayoutParams position=stacked?new LinearLayout.LayoutParams(-1,dp(48)):
                style==DepartureStyle.CLASSIC?new LinearLayout.LayoutParams(classicWidth,dp(48)):
                new LinearLayout.LayoutParams(0,dp(48),1);
            if(stacked)position.bottomMargin=dp(4);
            choices.addView(option,position);
            option.setOnClickListener(selected -> {
                if(commuter)commuterStyle=style;
                else detailStyle=style;
                repo.prefs.edit().putString(commuter?DepartureStyle.COMMUTER_KEY:DepartureStyle.DETAIL_KEY,style.id).apply();
                refreshMore();
            });
        }
        content.addView(choices,new LinearLayout.LayoutParams(-1,-2));
        space(content,9);
    }

    private void renderMore(){
        status.setVisibility(View.GONE);
        String title=settingsSection.isEmpty()?"Einstellungen":settingsSection.equals("display")?"Abfahrtsanzeige":settingsSection.equals("timetable")?"Offline-Fahrplan":settingsSection.equals("import")?"Aus PWA importieren":settingsSection.equals("push")?"Benachrichtigungen":settingsSection.equals("push-delivery")?"Push-Hinweise":settingsSection.equals("push-filters")?"Auswahl":settingsSection.equals("push-info")?"Infos":settingsSection.equals("city")?"Stadtprofil":settingsSection.equals("modes")?"Verkehrsmittel":settingsSection.equals("radius")?"Suchradius":settingsSection.equals("location")?"Standort & Nähe":settingsSection.equals("favorites")?"Favoriten":settingsSection.equals("about")?"App & Updates":"Gehen & Reserve";
        boolean roundSubpage=(settingsSection.equals("display")||settingsSection.equals("import"))
            &&getResources().getConfiguration().isScreenRound();
        WatchLayout layout=WatchLayout.of(getResources());
        TextView heading=text(title,roundSubpage&&layout.largeText&&layout.width<210?15:17,WHITE,true);
        heading.setGravity(Gravity.CENTER);
        heading.setAccessibilityHeading(true);
        if(roundSubpage){
            float radius=getResources().getDisplayMetrics().widthPixels/2f;
            float contentWidth=radius*2-root.getPaddingLeft()-root.getPaddingRight();
            float halfLabel=Math.min(heading.getPaint().measureText(title),contentWidth)/2+dp(4);
            float safeTop=radius-(float)Math.sqrt(radius*radius-halfLabel*halfLabel);
            heading.setPadding(0,Math.max(0,Math.round(safeTop)-root.getPaddingTop()),0,0);
        }
        content.addView(heading,new LinearLayout.LayoutParams(-1,-2));
        space(content,settingsSection.equals("display")?10:14);
        if(settingsSection.equals("timetable")){
            centered(content,repo.timetable.status(System.currentTimeMillis()),13,MINT,true);space(content,9);
            centered(content,repo.timetable.details(System.currentTimeMillis()),12,MUTED,false);space(content,12);
            fullButton(content,timetableRequest!=null&&!timetableRequest.isDone()?"Wird aktualisiert …":"Fahrplan aktualisieren","primary",()->maybeUpdateTimetable(true));
            if(!repo.timetable.updateMessage.isEmpty()){centered(content,repo.timetable.updateMessage,12,AMBER,false);space(content,9);}
            centered(content,"Alle Wiener-Linien-Abfahrten auf der Uhr. Mit Internet täglich nach Änderungen suchen; vor Ablauf erneuern. Ohne neue gültige Daten bleibt nur Live mit Verbindung verfügbar. Keine Live-Verspätungen oder aktuellen Störungen im Offline-Fahrplan.",12,MUTED,false);
        }else if(settingsSection.equals("display")){
            renderDepartureStyles(true);
            renderDepartureStyles(false);
            centered(content,"Nähe und Stationsfavoriten zeigen klassische Stationskarten.",12,MUTED,false);
        }else if(settingsSection.equals("push")){renderPush();
        }else if(settingsSection.equals("push-delivery")){renderPushDelivery();
        }else if(settingsSection.equals("push-filters")){renderPushFilters();
        }else if(settingsSection.equals("push-info")){renderPushInfo();
        }else if(settingsSection.equals("city")){
            centered(content,"Aktuell: "+CityProfiles.name(repo.cities.current()),12,MINT,true);space(content,8);
            for(String city:new String[]{"auto","wien","graz","linz","salzburg"}){boolean selected=repo.cities.preference.equals(city);fullButton(content,(selected?"✓ ":"")+(city.equals("auto")?"Automatisch":CityProfiles.name(city)),selected?"selected":"secondary",()->chooseCity(city));}
            centered(content,"Wien ist Standard. Automatisch wechselt nur mit frischem, genauem Standort in der sichtbaren App. Manuell beginnt die Ansicht in der Stadtmitte; Gehzeiten bleiben dabei ungewiss.",12,MUTED,false);space(content,7);
            centered(content,"Salzburg: Fahrplanzeiten. Regionale Störungsmeldungen sind noch nicht angebunden. Smartphone und Uhr wählen ihre Stadt unabhängig.",12,MUTED,false);
        }else if(settingsSection.equals("radius")){
            centered(content,"Stationen im Umkreis",12,MUTED,false);space(content,10);
            for(int r:new int[]{300,600,1000})fullButton(content,(repo.prefs.getInt("radius",300)==r?"✓ ":"")+r+" m",repo.prefs.getInt("radius",300)==r?"selected":"secondary",()->{repo.prefs.edit().putInt("radius",r).apply();refreshMore();});
        }else if(settingsSection.equals("modes")){
            String[] keys=WearPolicy.MODES,labels=WearPolicy.MODE_LABELS;
            for(int i=0;i<keys.length;i++){String key=keys[i],label=labels[i];fullButton(content,(repo.modeAllowed(key)?"✓ ":"○ ")+label,repo.modeAllowed(key)?"selected":"secondary",()->{repo.prefs.edit().putBoolean("mode_"+key,!repo.modeAllowed(key)).apply();refreshMore();});}
        }else if(settingsSection.equals("walking")){
            centered(content,"Gehgeschwindigkeit",12,MUTED,false);space(content,9);
            for(float speed:new float[]{3.5f,4.5f,5.5f})fullButton(content,(repo.prefs.getFloat("speed",4.5f)==speed?"✓ ":"")+String.valueOf(speed).replace('.',',')+" km/h",repo.prefs.getFloat("speed",4.5f)==speed?"selected":"secondary",()->{repo.prefs.edit().putFloat("speed",speed).apply();refreshMore();});
            fullButton(content,"Reserve: "+repo.prefs.getInt("buffer",1)+" Min.",()->{repo.prefs.edit().putInt("buffer",(repo.prefs.getInt("buffer",1)+1)%6).apply();refreshMore();});
        }else if(settingsSection.equals("location")){
            centered(content,locationMessage.isEmpty()?repo.locationStatus():locationMessage,12,MUTED,false);space(content,12);
            fullButton(content,hasLocationPermission()?"Standort neu suchen":"Standort aktivieren","primary",()->startLocation(true));
            menuRow("Suchradius",repo.prefs.getInt("radius",300)+" m","⌖",()->section("radius"));
            menuRow("Verkehrsmittel","U-Bahn, Tram, Bus, S-Bahn","≋",()->section("modes"));
            fullButton(content,"Standorteinstellungen","quiet",()->openLocationSettings());
        }else if(settingsSection.equals("favorites")){
            fullButton(content,"Aus PWA importieren","primary",this::openImportMenu);
            fullButton(content,"Ans Handy senden","secondary",()->openTransfer("to-phone"));
            space(content,6);
            centered(content,"Sortierung auf dieser Uhr",12,MUTED,false);space(content,10);
            for(boolean distance:new boolean[]{false,true})fullButton(content,(repo.prefs.getBoolean("sortDistance",false)==distance?"✓ ":"")+(distance?"Nähesten zuerst":"Meine Reihenfolge"),repo.prefs.getBoolean("sortDistance",false)==distance?"selected":"secondary",()->{repo.prefs.edit().putBoolean("sortDistance",distance).apply();refreshMore();});
            space(content,6);centered(content,"Verbindungen im Detail speichern oder entfernen. Favoriten bleiben lokal auf dieser Uhr.",12,MUTED,false);
        }else if(settingsSection.equals("import")){
            fullButton(content,"Alles importieren","primary",()->openTransfer("to-watch",TransferManager.ImportMode.ALL));
            fullButton(content,"Stationen & Linien",()->openTransfer("to-watch",TransferManager.ImportMode.STATIONS));
            fullButton(content,"Routen",()->openTransfer("to-watch",TransferManager.ImportMode.ROUTES));
            fullButton(content,"Abfahrtstafeln",()->openTransfer("to-watch",TransferManager.ImportMode.COMMUTER));
            fullButton(content,"Datei importieren","quiet",this::chooseFavoriteFile);
            if(!operationMessage.isEmpty()){space(content,8);centered(content,operationMessage,12,MINT,false);}
        }else if(settingsSection.equals("about")){
            centered(content,"Installiert · "+BuildConfig.VERSION_NAME,13,MINT,true);space(content,8);
            if(!updateMessage.isEmpty()){
                TextView result=centered(content,updateMessage,13,updateError?AMBER:WHITE,true);
                result.setAccessibilityLiveRegion(View.ACCESSIBILITY_LIVE_REGION_POLITE);
                if(!updateDetail.isEmpty()){space(content,3);centered(content,updateDetail,12,MUTED,false);}
                space(content,9);
            }
            Button check=button(updating?"Prüfe Updates …":updateError?"Erneut versuchen":"Auf Update prüfen","primary");
            check.setEnabled(!updating);check.setOnClickListener(v->checkUpdate());
            content.addView(check,new LinearLayout.LayoutParams(-1,-2));space(content,7);
            fullButton(content,"Akku sparen",()->section("battery"));
            fullButton(content,"Abfahrten aktualisieren",()->{returnHome();refresh();});
            space(content,8);centered(content,"Abfahrten alle "+(powerSaver.active?"90":"30")+" s bei sichtbarer App. Keine Ortung im Hintergrund.",12,MUTED,false);
        }else if(settingsSection.equals("battery")){
            centered(content,"Ultra-Sparmodus",16,WHITE,true);space(content,8);centered(content,powerSaver.percent<0?"Akkustand nicht verfügbar":powerSaver.percent+" % Akku · "+(powerSaver.active?"Sparmodus aktiv":"Normalbetrieb"),12,MINT,true);space(content,8);
            fullButton(content,powerSaver.enabled?"✓ Automatisch unter 20 %":"Unter 20 % aktivieren",powerSaver.enabled?"selected":"primary",()->{powerSaver.enabled=!powerSaver.enabled;repo.prefs.edit().putBoolean("ultraBattery",powerSaver.enabled).apply();applyBattery(powerSaver.percent);refreshMore();});
            centered(content,"Optional: Standort höchstens alle 5 Minuten als einzelne Ortung, Abfahrten alle 90 Sekunden, Anzeige alle 30 Sekunden. Eine manuelle Standortsuche bleibt möglich. Alte Positionen und Abfahrten werden weiterhin als unsicher markiert.",12,MUTED,false);space(content,8);centered(content,"Ab 25 % Akku automatisch zurück zum Normalbetrieb mit Hinweis. Keine Abfragen im Hintergrund. QR-Übertragung und bestätigter Update-Download bleiben sichtbar wach.",12,MUTED,false);
        }else{
            menuRow("Favoriten",repo.favorites.size()+" Station/Linie · "+repo.journeys.all().length()+" Routen","☆",()->section("favorites"));
            menuRow("Abfahrtsanzeige","Tafeln & Details","◉",()->section("display"));
            menuRow("Störungen","Wiener Linien","⚠︎",()->openAlerts(""));
            if(push.ready()||push.enabled())menuRow("Push","Hinweise auf dieser Uhr","◉",()->section("push"));
            menuRow("Stadtprofil",CityProfiles.name(repo.cities.current())+(repo.cities.preference.equals("auto")?" · automatisch":" · manuell"),"⌖",()->section("city"));
            menuRow("Standort & Nähe",repo.prefs.getInt("radius",300)+" m · Verkehrsmittel","⌖",()->section("location"));
            menuRow("Gehen & Reserve",String.valueOf(repo.prefs.getFloat("speed",4.5f)).replace('.',',')+" km/h · "+repo.prefs.getInt("buffer",1)+" Min.","↗",()->section("walking"));
            menuRow("Offline-Fahrplan",repo.timetable.status(System.currentTimeMillis()),"↓",()->section("timetable"));
            menuRow("App & Updates","v"+BuildConfig.VERSION_NAME,"↻",()->section("about"));
        }
        space(content,7);fullButton(content,"Zurück","quiet",()->onBackPressed());
    }
    private void openImportMenu(){
        operationMessage="";
        if(screen.equals("more"))section("import");
        else {screen="more";settingsSection="import";renderLayout();}
    }
    private void refreshMore(){int y=openingPage?0:scroll.getScrollY();content.removeAllViews();renderMore();restoreScroll(y);}
    private boolean hasLocationPermission(){return checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION)==PackageManager.PERMISSION_GRANTED||checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION)==PackageManager.PERMISSION_GRANTED;}
    private void chooseCity(String city){stopLocation();resetDepartureScope();repo.selectCity(city);locationMessage="";detailStop=null;refreshMore();if(active&&hasLocationPermission())startLocation(false);}
    private boolean locationScreen(){return screen.equals("home")&&!showingCommuter()||screen.equals("detail")||screen.equals("approach")||screen.equals("journey")&&currentJourney()!=null&&currentJourney().optJSONObject("from").optString("kind").equals("current")||screen.equals("more")&&settingsSection.equals("location");}
    private void readBattery(Intent intent){if(intent==null)return;int level=intent.getIntExtra(BatteryManager.EXTRA_LEVEL,-1),scale=intent.getIntExtra(BatteryManager.EXTRA_SCALE,-1);if(level<0||scale<=0)return;applyBattery(Math.min(100,Math.round(level*100f/scale)));}
    void applyBattery(int percent){
        boolean changed=powerSaver.update(percent);repo.prefs.edit().putBoolean("ultraBatteryActive",powerSaver.active).apply();
        if(changed&&!powerSaver.active)batteryMessage=powerSaver.percent>=25?"Akku erholt · wieder Normalbetrieb.":"Ultra-Sparmodus aus · Normalbetrieb.";
        else if(powerSaver.active)batteryMessage="Ultra-Sparmodus · "+powerSaver.percent+" % Akku · Zeiten alle 90 s";
        else if(powerSaver.percent>=0&&powerSaver.percent<20)batteryMessage="Akku unter 20 % · Ultra-Sparmodus optional aktivieren.";
        else if(!batteryMessage.startsWith("Akku erholt"))batteryMessage="";
        if(changed){stopLocation();if(active&&locationScreen())startLocation(false);handler.removeCallbacks(departureTicker);handler.removeCallbacks(renderTicker);if(active){handler.postDelayed(departureTicker,powerSaver.departureInterval());handler.postDelayed(renderTicker,powerSaver.renderInterval());}}
        if(active&&content!=null){if(screen.equals("more")&&settingsSection.equals("battery"))refreshMore();else if(!screen.equals("more"))renderContent();}
    }
    private void updateLocationUi(){if(screen.equals("more")){if(settingsSection.equals("location"))refreshMore();}else renderContent();}
    private void openLocationSettings(){
        Intent intent=hasLocationPermission()?new Intent(Settings.ACTION_LOCATION_SOURCE_SETTINGS):new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS,android.net.Uri.parse("package:"+getPackageName()));
        try{startActivity(intent);}catch(ActivityNotFoundException e){locationMessage="Standortfreigabe in den Einstellungen der Uhr prüfen.";updateLocationUi();}
    }
    private void startLocation(boolean fromUser){
        if(!active)return;
        if(!powerSaver.locationDue(SystemClock.elapsedRealtime(),lastLocationAttempt,fromUser))return;
        if(!hasLocationPermission()){
            locationMessage="Standort für foama-wien erlauben. Favoriten bleiben nutzbar.";updateLocationUi();
            if(fromUser)requestPermissions(new String[]{Manifest.permission.ACCESS_COARSE_LOCATION,Manifest.permission.ACCESS_FINE_LOCATION},11);
            return;
        }
        lastLocationAttempt=SystemClock.elapsedRealtime();watchLocation.start(checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION)==PackageManager.PERMISSION_GRANTED,powerSaver.active,!OfflineTimetable.online(this));
    }
    private void maybeUpdateTimetable(boolean force){
        if(!active||timetableRequest!=null&&!timetableRequest.isDone()||!force&&!repo.timetable.due(System.currentTimeMillis()))return;
        if(!OfflineTimetable.online(this)){if(force){repo.timetable.updateMessage="Kein Internet. Zum Aktualisieren verbinden.";if(screen.equals("more"))refreshMore();}return;}
        RequestScope scope=new RequestScope();timetableScope=scope;
        if(force){timetableManual=true;getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);repo.timetable.updateMessage="Fahrplan wird geprüft …";}
        timetableRequest=timetableNetwork.submit(()->{
            try{repo.timetable.update(scope,force);}catch(Exception ignored){}
            handler.post(()->{if(active&&timetableScope==scope&&!scope.isCancelled()){if(timetableManual){timetableManual=false;if(!updateDownloading&&transfer==null)getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);}if(screen.equals("more")&&settingsSection.equals("timetable"))refreshMore();else if(!screen.equals("more"))renderContent();}});
        });
        if(force&&screen.equals("more"))refreshMore();
    }
    private void stopLocation(){if(watchLocation!=null)watchLocation.stop();}
    @Override public void onRequestPermissionsResult(int code,String[] permissions,int[] results){super.onRequestPermissionsResult(code,permissions,results);if(code==WatchPush.PERMISSION){push.permissionResult();return;}if(code==11&&active){locationDenied=!hasLocationPermission();if(!locationDenied)startLocation(false);else{locationMessage="Standort nicht erlaubt. Freigabe in den App-Einstellungen der Uhr ändern.";updateLocationUi();}}}
    void returnHome(){if(screen.equals("detail"))stopRailRequest();stopAlertsRequest();selectedTrip=null;detailParentStation=null;boolean resumeData=dataPausedForAlerts||screen.equals("file-import")||screen.equals("transfer");if(screen.equals("journey")||screen.equals("approach")||detailFromJourney)resetDepartureScope();detailFromJourney=detailFromStationFavorites=false;dataPausedForAlerts=false;alertsParentSection=null;modesFromHome=false;screen="home";renderLayout();if(active){if(resumeData&&locationScreen())startLocation(false);refresh();}}
    void navigateBack() {
        if(updateDialog!=null){cancelUpdate();return;}
        if(ringDialog!=null){
            ringFullscreen=false;suspendRingWindow();
            syncDetailDisplay();
            rememberStationDetail(scroll.getScrollY());renderContent();return;
        }
        if(screen.equals("detail")&&detailParentStation!=null){openConnection(detailParentStation,"","");return;}
        if(screen.equals("approach")){resetDepartureScope();screen="detail";renderLayout();refresh();return;}
        if(screen.equals("file-import")){pendingFile=null;cancelFileRead();filePreview=null;returnFromFileImport();return;}
        if(screen.equals("journey-options")||screen.equals("detail")&&detailFromJourney){
            detailFromJourney=false;resetDepartureScope();screen="journey";renderLayout();refresh();return;
        }
        if(screen.equals("alerts")&&alertsParentSection!=null){
            stopAlertsRequest();screen="more";settingsSection=alertsParentSection;alertsParentSection=null;renderLayout();return;
        }
        if(screen.equals("transfer")){
            closeTransfer();
            if(transferFromHome){returnHome();return;}
            screen="more";settingsSection=transferParentSection;renderLayout();
            if(active&&(!view.equals("fav")||!favoriteView.equals("commuter")))startLocation(false);
            return;
        }
        if(screen.equals("more")&&!settingsSection.isEmpty()&&!(modesFromHome&&settingsSection.equals("modes"))){
            String parent=settingsSection.startsWith("push-")?"push":
                settingsSection.equals("import")?"favorites":
                settingsSection.equals("radius")||settingsSection.equals("modes")?"location":"";
            section(parent);return;
        }
        if(!screen.equals("home")){returnHome();return;}
        stopForegroundWork();finish();
    }
    @Override public void onBackPressed(){navigateBack();}
    @Override public void onUserInteraction(){super.onUserInteraction();detailDisplay.wake();}
    @Override public boolean onGenericMotionEvent(android.view.MotionEvent event){if(event.getAction()==MotionEvent.ACTION_SCROLL&&event.isFromSource(InputDevice.SOURCE_ROTARY_ENCODER)){detailDisplay.wake();scroll.smoothScrollBy(0,Math.round(-event.getAxisValue(MotionEvent.AXIS_SCROLL)*dp(72)));return true;}return super.onGenericMotionEvent(event);}
    @Override public boolean dispatchTouchEvent(MotionEvent event){
        int action=event.getActionMasked();
        if(action==MotionEvent.ACTION_DOWN){touchX=event.getX();touchY=event.getY();swipeConsumed=false;verticalGesture=false;}
        if(event.getPointerCount()>1)verticalGesture=true;
        if(action==MotionEvent.ACTION_MOVE||action==MotionEvent.ACTION_UP){
            float x=Math.abs(event.getX()-touchX),y=Math.abs(event.getY()-touchY);
            if(!swipeConsumed&&y>dp(12)&&y>x)verticalGesture=true;
            if(!verticalGesture&&!swipeConsumed&&x>=dp(56)&&x>y*1.8f){
                swipeConsumed=true;MotionEvent cancel=MotionEvent.obtain(event);cancel.setAction(MotionEvent.ACTION_CANCEL);super.dispatchTouchEvent(cancel);cancel.recycle();
            }
            if(swipeConsumed){if(action==MotionEvent.ACTION_UP){swipeConsumed=false;navigateBack();}return true;}
        }
        if(action==MotionEvent.ACTION_CANCEL){swipeConsumed=false;verticalGesture=true;}
        return super.dispatchTouchEvent(event);
    }
    void openTransfer(String direction){openTransfer(direction,TransferManager.ImportMode.LEGACY);}
    void openTransfer(String direction,TransferManager.ImportMode mode){
        if(!active)return;if(direction.equals("to-phone")&&repo.favorites.isEmpty()&&repo.journeys.all().length()==0){operationMessage="Noch keine Favoriten auf dieser Uhr.";section("favorites");return;}
        transferFromHome=screen.equals("home");
        transferParentSection=settingsSection;
        closeTransfer();stopLocation();resetDepartureScope();transfer=new TransferManager(BuildConfig.FOAMA_BASE_URL,direction,mode);transferRequests=transferConnectionFactory==null?new RequestScope():new RequestScope(transferConnectionFactory);transferMessage="Transfer wird vorbereitet …";screen="transfer";transferBusy=true;transferDeadlineElapsed=SystemClock.elapsedRealtime()+600000;armTransferTimeout();renderLayout();
        TransferManager current=transfer;RequestScope scope=transferRequests;transferRequest=network.submit(()->{
            try{current.create(scope);if(direction.equals("to-phone")){org.json.JSONArray rows=new org.json.JSONArray();for(Repo.Favorite f:repo.favorites)rows.put(f.toJson());current.send(rows,repo.journeys.all(),scope);}scope.check();
                runOnUiThread(()->{if(!transferValid(current,scope))return;transferBusy=false;armTransferTimeout();if(transferExpired()){finishTransfer("Code abgelaufen. Zurück und neuen Code öffnen.");return;}try{transferQr=qrBitmap(current.qrUrl());transferMessage="Mit der Handy-Kamera scannen";}catch(Exception e){finishTransfer("QR-Code nicht verfügbar. Bitte erneut starten.");return;}renderContent();handler.postDelayed(transferTicker,4000);});
            }catch(Exception e){runOnUiThread(()->{if(!transferValid(current,scope))return;finishTransfer("Transfer nicht erreichbar. Zurück und erneut versuchen.");});}
        });
    }
    private boolean transferValid(TransferManager manager,RequestScope scope){return active&&screen.equals("transfer")&&transfer==manager&&!manager.closed&&transferRequests==scope&&!scope.isCancelled();}
    private boolean transferExpired(){return SystemClock.elapsedRealtime()>=transferDeadlineElapsed||(transfer!=null&&transfer.expiresAt>0&&System.currentTimeMillis()>=transfer.expiresAt);}
    private void armTransferTimeout(){
        handler.removeCallbacks(transferTimeout);long remaining=transferDeadlineElapsed-SystemClock.elapsedRealtime();
        if(transfer!=null&&transfer.expiresAt>0)remaining=Math.min(remaining,transfer.expiresAt-System.currentTimeMillis());
        handler.postDelayed(transferTimeout,Math.max(0,remaining));
    }
    private void updateTransferScreenAwake(){
        if(active&&screen.equals("transfer")&&transfer!=null&&!transfer.closed)getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
    }
    private void finishTransfer(String message){
        handler.removeCallbacks(transferTicker);handler.removeCallbacks(transferTimeout);
        if(transferRequests!=null)transferRequests.cancel();if(transferRequest!=null)transferRequest.cancel(true);
        if(transfer!=null)transfer.destroy();if(transferQr!=null){transferQr.recycle();transferQr=null;}
        transferPreview=null;transferBusy=false;transferMessage=message;updateTransferScreenAwake();
        if(screen.equals("transfer"))renderContent();
    }
    private void completeTransfer(String message){
        String imported=importedFavoriteView;finishTransfer(message);importedFavoriteView="";
        if(imported.isEmpty())return;
        closeTransfer();favoriteView=imported;repo.prefs.edit().putString("favoriteView",imported).apply();settingsSection="";detailFromJourney=false;dataPausedForAlerts=false;
        resetDepartureScope();changeView("fav");if(active&&locationScreen())startLocation(false);
        Toast.makeText(this,imported.equals("commuter")?"Abfahrtstafel übernommen":"Favoriten übernommen",Toast.LENGTH_SHORT).show();
    }
    static android.graphics.Bitmap qrBitmap(String url)throws Exception{
        java.util.Map<com.google.zxing.EncodeHintType,Object> hints=new java.util.EnumMap<>(com.google.zxing.EncodeHintType.class);hints.put(com.google.zxing.EncodeHintType.MARGIN,4);hints.put(com.google.zxing.EncodeHintType.ERROR_CORRECTION,com.google.zxing.qrcode.decoder.ErrorCorrectionLevel.M);
        com.google.zxing.common.BitMatrix matrix=new com.google.zxing.qrcode.QRCodeWriter().encode(url,com.google.zxing.BarcodeFormat.QR_CODE,420,420,hints);int[] pixels=new int[matrix.getWidth()*matrix.getHeight()];for(int y=0;y<matrix.getHeight();y++)for(int x=0;x<matrix.getWidth();x++)pixels[y*matrix.getWidth()+x]=matrix.get(x,y)?android.graphics.Color.BLACK:android.graphics.Color.WHITE;
        return android.graphics.Bitmap.createBitmap(pixels,matrix.getWidth(),matrix.getHeight(),android.graphics.Bitmap.Config.ARGB_8888);
    }
    private void renderTransfer(){
        updateTransferScreenAwake();
        status.setVisibility(View.GONE);
        if(transferQr!=null){ImageView image=new ImageView(this);image.setImageBitmap(transferQr);image.setContentDescription(transfer!=null&&transfer.mode==TransferManager.ImportMode.COMMUTER?"QR-Code für die Abfahrtstafel":"QR-Code zur privaten Favoritenübertragung");int width=Math.round(getResources().getDisplayMetrics().widthPixels/getResources().getDisplayMetrics().density),size=dp(Math.min(156,Math.round(width*.69f)));LinearLayout.LayoutParams params=new LinearLayout.LayoutParams(size,size);params.gravity=Gravity.CENTER_HORIZONTAL;content.addView(image,params);space(content,10);}
        centered(content,transferMessage,12,MINT,true);space(content,10);
        if(transfer!=null&&!transfer.closed){centered(content,"Display bleibt während der Übertragung an.",12,MUTED,false);space(content,8);}
        if(transferPreview!=null)renderTransferPreview(transferPreview,transfer.mode);
        else if(transfer!=null&&!transfer.closed&&!transferBusy&&(transferQr!=null||!importedFavoriteView.isEmpty()))
            fullButton(content,"Übernahme prüfen",this::pollTransfer);
        fullButton(content,"Zurück","quiet",()->navigateBack());
    }
    private void renderTransferPreview(TransferManager.Preview preview,TransferManager.ImportMode mode) {
        if(mode.stations||mode.routes) {
            List<String> counts=new ArrayList<>();
            if(mode.stations)counts.add(preview.favorites.length()+" Station/Linie");
            if(mode.routes)counts.add(preview.journeys.length()+" Routen neu/aktualisiert");
            if(preview.duplicates>0)counts.add(preview.duplicates+" bereits gespeichert");
            if(preview.unknown>0)counts.add(preview.unknown+" übersprungen");
            centered(content,String.join(" · ",counts),12,MUTED,false);space(content,8);
            int stations=Math.min(mode==TransferManager.ImportMode.ALL?3:8,preview.favorites.length());
            for(int i=0;i<stations;i++){
                JSONObject f=preview.favorites.optJSONObject(i);
                String route=f.optString("route"), direction=f.optString("towards");
                String label=f.optString("stopName")+(route.isEmpty()?"":" · "+route+(direction.isEmpty()?"":" → "+direction));
                centered(content,label,12,WHITE,false);space(content,4);
            }
            int routes=Math.min(mode==TransferManager.ImportMode.ALL?3:6,preview.journeys.length());
            for(int i=0;i<routes;i++){
                centered(content,preview.journeys.optJSONObject(i).optString("name"),12,WHITE,true);space(content,4);
            }
        }
        if(preview.commuter!=null)renderCommuterPreview(preview.commuter);
        if(mode==TransferManager.ImportMode.COMMUTER&&preview.commuter.board==null)return;
        String label=mode==TransferManager.ImportMode.ALL?"Alles übernehmen":
            mode==TransferManager.ImportMode.COMMUTER?"Tafel übernehmen":
            mode==TransferManager.ImportMode.ROUTES?"Routen übernehmen":
            mode==TransferManager.ImportMode.STATIONS?"Stationen übernehmen":"Favoriten übernehmen";
        fullButton(content,label,"primary",this::confirmTransfer);
    }
    private void renderCommuterPreview(CommuterBoard.Preview preview) {
        CommuterBoard board = preview.board;
        if (board == null) {
            centered(content,"Diese Tafel hat keine passenden Halte für die Uhr.",13,AMBER,true);
            return;
        }
        centered(content,board.name,17,WHITE,true);
        space(content,6);
        for (Repo.Stop stop : board.stops()) centered(content,stop.name,12,MUTED,false);
        if (preview.skipped>0)
            centered(content,preview.skipped+(preview.skipped==1?" Eintrag":" Einträge")+" übersprungen",12,AMBER,false);
        if (repo.commuterBoard!=null)
            centered(content,"Diese Auswahl ersetzt „"+repo.commuterBoard.name+"“ auf der Uhr.",12,MUTED,false);
        space(content,8);
    }

    private void pollTransfer() {
        if (!active||!screen.equals("transfer")||transfer==null||transfer.closed||transferBusy||transferPreview!=null) return;
        handler.removeCallbacks(transferTicker);
        if (transferExpired()) { finishTransfer("Code abgelaufen. Zurück und neuen Code öffnen.");return; }
        TransferManager current=transfer;RequestScope scope=transferRequests;
        boolean saved=!importedFavoriteView.isEmpty();
        transferBusy=true;
        transferRequest=network.submit(() -> {
            try {
                JSONObject value=current.poll(scope);
                String state=value.optString("status");
                boolean done=state.equals("done");
                if (saved && state.equals("ready")) {current.acknowledge(scope);done=true;}
                boolean completed=done;
                boolean ready=!saved&&state.equals("ready")&&current.direction.equals("to-watch");
                TransferManager.Preview preview=ready?current.previewUpload(current.decrypt(value),repo):null;
                scope.check();
                runOnUiThread(() -> {
                    if (!transferValid(current,scope)) return;
                    transferBusy=false;
                    if (transferExpired()) {finishTransfer("Code abgelaufen. Zurück und neuen Code öffnen.");return;}
                    if (completed) {completeTransfer("Übertragung abgeschlossen.");return;}
                    if (preview!=null) {
                        transferPreview=preview;
                        transferMessage=current.mode==TransferManager.ImportMode.COMMUTER?"Abfahrtstafel prüfen":"Import prüfen";
                        if (transferQr!=null) {transferQr.recycle();transferQr=null;}
                    } else handler.postDelayed(transferTicker,4000);
                    renderContent();
                });
            } catch (Exception e) {
                runOnUiThread(() -> {
                    if (!transferValid(current,scope)) return;
                    transferBusy=false;transferMessage=saved?pendingTransferMessage(current):"Noch keine Übernahme. Verbindung prüfen oder erneut versuchen.";
                    renderContent();handler.postDelayed(transferTicker,5000);
                });
            }
        });
    }

    private static String pendingTransferMessage(TransferManager transfer) {
        return (transfer.mode==TransferManager.ImportMode.COMMUTER?"Tafel":"Favoriten")+" gespeichert. Abschluss bitte erneut prüfen.";
    }

    void confirmTransfer() {
        if (transferPreview==null||transferBusy||transfer==null||transfer.closed) return;
        if (transferExpired()) {finishTransfer("Code abgelaufen. Zurück und neuen Code öffnen.");return;}
        boolean board=transferPreview.commuter!=null&&transferPreview.commuter.board!=null;
        if (transfer.mode==TransferManager.ImportMode.COMMUTER&&!board)return;
        try {
            repo.mergeTransfer(transferPreview);
            importedFavoriteView=board?"commuter":
                transferPreview.journeys.length()>0||transfer.mode==TransferManager.ImportMode.ROUTES?"routes":
                transferPreview.favorites.length()>0||transfer.mode==TransferManager.ImportMode.STATIONS?"stations":
                favoriteRoutes()?"routes":"stations";
        } catch (Exception error) {transferMessage="Speichern nicht möglich. Bitte erneut versuchen.";renderContent();return;}
        transferPreview=null;
        transferMessage="Gespeichert. Transfer wird abgeschlossen …";
        acknowledgeTransfer(transfer,transferRequests);
    }

    private void acknowledgeTransfer(TransferManager current,RequestScope scope) {
        transferBusy=true;renderContent();
        transferRequest=network.submit(() -> {
            try {
                current.acknowledge(scope);
                runOnUiThread(() -> {if (transferValid(current,scope)) completeTransfer("Übertragung abgeschlossen. Transferinhalt gelöscht.");});
            } catch (Exception e) {
                runOnUiThread(() -> {
                    if (!transferValid(current,scope)) return;
                    transferBusy=false;transferMessage=pendingTransferMessage(current);
                    renderContent();handler.postDelayed(transferTicker,4000);
                });
            }
        });
    }
    private void closeTransfer(){handler.removeCallbacks(transferTicker);handler.removeCallbacks(transferTimeout);getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);if(transferRequests!=null)transferRequests.cancel();if(transferRequest!=null)transferRequest.cancel(true);if(transfer!=null)transfer.destroy();if(transferQr!=null){transferQr.recycle();transferQr=null;}transfer=null;transferRequests=null;transferPreview=null;transferBusy=false;importedFavoriteView="";}
    void chooseFavoriteFile(){
        if(!screen.equals("file-import"))fileParent=screen.equals("more")&&settingsSection.equals("import")?"import":"routes";
        cancelFileRead();filePreview=null;fileMessage="Wähle eine foama-wien-Favoriten-Datei (JSON).";screen="file-import";renderLayout();
        Intent intent=new Intent(Intent.ACTION_OPEN_DOCUMENT).setType("application/json").addCategory(Intent.CATEGORY_OPENABLE).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
        try{startActivityForResult(intent,IMPORT_FILE);}catch(ActivityNotFoundException e){fileMessage="Auf dieser Uhr ist keine Dateiauswahl verfügbar. Bitte die Routen aus der PWA per QR übernehmen.";renderContent();}
    }
    @Override protected void onActivityResult(int request,int result,Intent data){
        super.onActivityResult(request,result,data);if(request!=IMPORT_FILE)return;
        if(result==RESULT_OK&&data!=null&&data.getData()!=null&&"content".equals(data.getData().getScheme())){pendingFile=data.getData();screen="file-import";fileMessage="Datei wird geprüft …";if(active)consumePendingFile();}
        else{pendingFile=null;fileMessage="Keine Datei ausgewählt. Deine Favoriten bleiben erhalten.";if(active)renderContent();}
    }
    private void consumePendingFile(){
        if(!active||pendingFile==null||!screen.equals("file-import"))return;
        android.net.Uri uri=pendingFile;pendingFile=null;cancelFileRead();RequestScope scope=new RequestScope();fileScope=scope;fileMessage="Datei wird geprüft …";renderLayout();getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        fileRequest=network.submit(()->{java.io.InputStream stream=null;try{
            scope.check();stream=getContentResolver().openInputStream(uri);scope.check();fileStream=stream;scope.check();TransferManager.Preview preview=FavoriteFile.preview(stream,repo,scope);
            runOnUiThread(()->{if(!fileValid(scope))return;filePreview=preview;fileMessage="Import prüfen";renderContent();});
        }catch(Exception e){runOnUiThread(()->{if(!fileValid(scope))return;filePreview=null;fileMessage="Datei konnte nicht übernommen werden. Bitte eine gültige foama-wien-Favoriten-Datei bis 512 KiB auswählen.";getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);renderContent();});}
        finally{if(fileStream==stream)fileStream=null;if(stream!=null)try{stream.close();}catch(Exception ignored){}}});
    }
    private boolean fileValid(RequestScope scope){return active&&screen.equals("file-import")&&fileScope==scope&&!scope.isCancelled();}
    private void cancelFileRead(){if(fileScope!=null)fileScope.cancel();if(fileRequest!=null)fileRequest.cancel(true);java.io.InputStream stream=fileStream;fileStream=null;if(stream!=null)try{stream.close();}catch(Exception ignored){}getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);}
    void confirmFileImport(){
        if(!active||!screen.equals("file-import")||filePreview==null)return;
        try{int stations=filePreview.favorites.length(),routes=filePreview.journeys.length();repo.mergeTransfer(filePreview);filePreview=null;cancelFileRead();operationMessage=stations+" Station/Linie und "+routes+" Route"+(routes==1?"":"n")+" übernommen.";returnFromFileImport();}
        catch(Exception e){fileMessage="Speichern nicht möglich. Deine bisherigen Favoriten bleiben erhalten.";renderContent();}
    }
    private void returnFromFileImport(){if(fileParent.equals("import")){screen="more";settingsSection="import";renderLayout();}else openRoutes();}
    private void renderFileImport(){
        status.setVisibility(View.GONE);centered(content,"Datei importieren",17,WHITE,true);space(content,8);centered(content,fileMessage,12,MUTED,false);space(content,8);
        if(filePreview!=null){centered(content,filePreview.journeys.length()+" Routen · "+filePreview.favorites.length()+" Station/Linie · "+filePreview.duplicates+" bereits gespeichert · "+filePreview.unknown+" übersprungen",12,MINT,true);space(content,8);
            if(filePreview.favorites.length()>0){centered(content,"Haltestellen & Linien",12,MINT,true);space(content,5);for(int i=0;i<Math.min(8,filePreview.favorites.length());i++){JSONObject f=filePreview.favorites.optJSONObject(i);centered(content,f.optString("stopName")+(f.optString("route").isEmpty()?"":" · "+f.optString("route")+" → "+f.optString("towards")),12,WHITE,false);space(content,5);}}
            if(filePreview.journeys.length()>0){centered(content,"Routen",12,MINT,true);space(content,5);}
            for(int i=0;i<Math.min(6,filePreview.journeys.length());i++){centered(content,filePreview.journeys.optJSONObject(i).optString("name"),14,WHITE,true);space(content,5);}
            fullButton(content,"Favoriten übernehmen","primary",this::confirmFileImport);
        }
        fullButton(content,"Andere Datei wählen",this::chooseFavoriteFile);fullButton(content,"Aus PWA per QR",()->{cancelFileRead();filePreview=null;openImportMenu();});fullButton(content,"Zurück","quiet",this::navigateBack);
    }
    private boolean onUpdatePage(){return screen.equals("more")&&settingsSection.equals("about");}

    private RequestScope newUpdateScope(){
        if(updateScope!=null)updateScope.cancel();
        updateScope=updateConnectionFactory==null?new RequestScope():new RequestScope(updateConnectionFactory);
        return updateScope;
    }

    private boolean updateValid(RequestScope scope){
        return (active||updateDownloading)&&onUpdatePage()&&updateScope==scope&&!scope.isCancelled();
    }

    private void setUpdateAwake(boolean awake){
        for(Window window:new Window[]{getWindow(),updateDialog==null?null:updateDialog.getWindow()})if(window!=null){
            if(awake)window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            else window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        }
    }

    private void resetUpdateTimeout(){
        handler.removeCallbacks(updateTimeout);
        handler.postDelayed(updateTimeout,UPDATE_TIMEOUT_MS);
    }

    void checkUpdate(){
        if(!active||!onUpdatePage()||updating||updateDialog!=null||permissionUpdate!=null)return;
        if(updateHandedToInstaller&&Updater.installPending(this))return;
        updateHandedToInstaller=false;
        RequestScope scope=newUpdateScope();
        updating=true;updateMessage="";updateDetail="";updateError=false;refreshMore();
        updateRequest=network.submit(()->{
            try{
                Updater.UpdateInfo update=Updater.check(this,scope);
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
        updating=false;refreshMore();
        WearUpdateDialog dialog=new WearUpdateDialog(this);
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
        if(!active||!onUpdatePage()||updateDialog==null)return;
        finishUpdate("","",false);
        permissionUpdate=update;
        installPermissionOpened=SystemClock.elapsedRealtime();
        try{Updater.requestInstallPermission(this);}
        catch(ActivityNotFoundException|SecurityException e){
            permissionUpdate=null;
            finishUpdate("Android-Freigabe nicht erreichbar","Öffne die Installationsfreigabe in den Einstellungen der Uhr.",true);
        }
    }

    private void resumeUpdateAfterPermission(){
        Updater.UpdateInfo update=permissionUpdate;
        permissionUpdate=null;
        if(update==null||!onUpdatePage())return;
        RequestScope scope=newUpdateScope();
        showUpdateOffer(update,scope);
        if(!getPackageManager().canRequestPackageInstalls())showInstallPermission(update,true);
        else if(SystemClock.elapsedRealtime()-installPermissionOpened<UPDATE_TIMEOUT_MS)startUpdateDownload(update,scope);
    }

    private void cancelUpdate(){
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
        Updater.clearDownloadCache(this);
        updateMessage=title;updateDetail=detail;updateError=error;
        if(active&&onUpdatePage())refreshMore();
    }

    private void startUpdateDownload(Updater.UpdateInfo update,RequestScope scope){
        if(!active||!updateValid(scope)||updating)return;
        if(!getPackageManager().canRequestPackageInstalls()){
            showInstallPermission(update,false);
            return;
        }
        updating=true;updateDownloading=true;
        WearUpdateDialog dialog=updateDialog;
        dialog.download(update,this::cancelUpdate);
        resetUpdateTimeout();
        updateRequest=network.submit(()->{
            try{
                Updater.download(this,update,new Updater.Callback(){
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
        if(!getPackageManager().canRequestPackageInstalls()){
            finishUpdate("Installationsfreigabe fehlt","Erlaube die Installation in Android.",true);
            return;
        }
        updateDialog.preparing();
        updateRequest=network.submit(()->{
            try{
                Updater.requestInstall(this,file,scope);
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
