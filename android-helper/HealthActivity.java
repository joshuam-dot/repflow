package io.github.joshuamdot.repflow.health;

import android.app.Activity;
import android.hardware.biometrics.BiometricManager;
import android.hardware.biometrics.BiometricPrompt;
import android.os.CancellationSignal;
import android.content.Intent;
import android.content.ClipData;
import android.content.ClipDescription;
import android.content.ClipboardManager;
import android.os.PersistableBundle;
import android.os.SystemClock;
import android.content.pm.PackageManager;
import android.content.pm.ShortcutInfo;
import android.content.pm.ShortcutManager;
import android.graphics.drawable.Icon;
import android.app.AlertDialog;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.graphics.Typeface;
import android.health.connect.*;
import android.health.connect.datatypes.*;
import android.net.Uri;
import android.os.Bundle;
import android.os.OutcomeReceiver;
import android.view.View;
import android.view.WindowManager;
import android.widget.*;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.Period;
import java.util.*;
import org.json.*;

public final class HealthActivity extends Activity {
    private final CheckBox[] choices=new CheckBox[HealthReader.permissions.length];
    private HealthReader reader;
    private int generation;
    private String prefix="android.permission.health.";
    private static final String SITE = "https://joshuam-dot.github.io/repflow/";
    private LinearLayout body;
    private TextView status, results;
    private Button read, send, download;
    private String payload;
    private Button bio;
    private CancellationSignal auth;
    private boolean protectedRead(){return HealthSync.protectedRead(this);}
    private void paintBio(){bio.setText(protectedRead()?"Disable device unlock for reads":"Require device unlock before reading");}
    private void verifyOwner(Runnable approved){
        int methods=BiometricManager.Authenticators.BIOMETRIC_STRONG | BiometricManager.Authenticators.DEVICE_CREDENTIAL;
        if(getSystemService(BiometricManager.class).canAuthenticate(methods)!=BiometricManager.BIOMETRIC_SUCCESS){
            status.setText("Set up Android screen lock or biometrics to use this option.");return;
        }
        if(auth!=null)auth.cancel();
        final CancellationSignal signal=new CancellationSignal();auth=signal;
        new BiometricPrompt.Builder(this).setTitle("Repflow Health").setSubtitle("Confirm before accessing Samsung Health")
          .setAllowedAuthenticators(methods).build().authenticate(signal,getMainExecutor(),new BiometricPrompt.AuthenticationCallback(){
            @Override public void onAuthenticationSucceeded(BiometricPrompt.AuthenticationResult result){
                if(auth!=signal||isDestroyed()||isFinishing())return;auth=null;approved.run();
            }
            @Override public void onAuthenticationError(int code,CharSequence error){
                if(auth==signal){auth=null;status.setText("Device unlock cancelled or unavailable.");}
            }
        });
    }
    private int dp(int n){return Math.round(n*getResources().getDisplayMetrics().density);}
    private TextView text(String s,int size,int color){
        TextView v=new TextView(this);v.setText(s);v.setTextSize(size);v.setTextColor(color);
        v.setPadding(0,dp(8),0,dp(8));body.addView(v);return v;
    }
    private Button button(String title,View.OnClickListener handler){
        Button v=new Button(this);v.setAllCaps(false);v.setText(title);v.setOnClickListener(handler);
        v.setMinHeight(dp(54));body.addView(v,new LinearLayout.LayoutParams(-1,-2));return v;
    }
    private CheckBox toggle(String title){
        CheckBox v=new CheckBox(this);v.setText(title);v.setChecked(false);v.setSaveEnabled(false);body.addView(v);
        v.setOnCheckedChangeListener((box,on)->{if(send!=null)clearPreview();});return v;
    }
    @Override protected void onCreate(Bundle saved){
        super.onCreate(saved);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
        ScrollView page=new ScrollView(this);page.setBackgroundColor(Color.rgb(15,16,19));
        body=new LinearLayout(this);body.setOrientation(LinearLayout.VERTICAL);
        body.setPadding(dp(22),dp(38),dp(22),dp(42));page.addView(body);setContentView(page);
        int orange=Color.rgb(255,122,66),light=Color.rgb(205,207,213);
        text("REPFLOW HEALTH    /    4.1",14,orange).setTypeface(Typeface.DEFAULT_BOLD);
        text("Samsung Health",28,Color.WHITE).setTypeface(Typeface.DEFAULT_BOLD);
        text("Allow Samsung Health to write the categories you select in Health Connect. Open Samsung Health to sync your watch first.",16,light);
        text("Privacy",19,Color.WHITE);
        text("Read-only access to 14 days of Samsung summaries. Manual by default. The optional Repflow Sync shortcut refreshes your selected totals when opened. Daily background reads require separate permission. No internet permission, ads or analytics.",15,light);
        syncStatus=text("",15,orange);syncStatus.setSaveEnabled(false);
        launch=button("Sync and open Repflow",v->startSync(false));
        pin=button("Add Repflow Sync shortcut",v->pinShortcut());
        daily=button("Enable daily refresh",v->toggleDaily());
        stop=button("Stop automatic sync and erase key",v->new AlertDialog.Builder(this)
            .setTitle("Stop automatic sync?").setMessage("Clears this helper’s key and daily snapshot. Existing logs stay. Disconnect the browser in More → Samsung Health too.")
            .setNegativeButton("Cancel",null).setPositiveButton("Stop sync",(d,w)->{clearPreview();busy(false);HealthSync.disable(this);paintSync();}).show());
        text("Select categories below before pairing. To change an existing selection, stop sync and pair again. Use the new shortcut as your gym icon. The old web icon cannot read Health Connect.",14,light);
        text("Manual previews use a fresh code. Automatic sync uses a one-time pairing key. Keep both private. Encrypted links may remain in Chrome history. Synced readings are excluded from Repflow cloud backups. Daily refresh keeps one encrypted snapshot here.",14,light);
        text("Averages are daily. Workout pulse and sleep stages use the longest available session per day. Turn on both heart rate and exercise times to see workout pulse.",14,light);
        for(int i=0;i<choices.length;i++){choices[i]=toggle(HealthReader.labels[i]);if(i<2)choices[i].setChecked(true);}
        pair=button("Pair for automatic sync",v->confirmPair());
        pairText=text("",17,orange);pairText.setSaveEnabled(false);
        copyKey=button("Copy pairing key",v->copyPairingKey());
        first=button("Continue pairing in Repflow",v->startSync(true));
        bio=button("",v->{
            clearPreview();
            verifyOwner(()->{if(!protectedRead())HealthSync.cancelDaily(this);
                getPreferences(MODE_PRIVATE).edit().putBoolean("protect",!protectedRead()).apply();paintBio();paintSync();});
        });paintBio();
        text("Optional Android biometric or screen lock check before each read. Clear preview when finished.",14,light);
        read=button("Read Health Connect",v->{clearPreview();if(protectedRead())verifyOwner(this::request);else request();});
        button("Open Health Connect settings",v->{
            try{startActivity(new Intent("android.health.connect.action.HEALTH_HOME_SETTINGS"));}
            catch(Exception e){status.setText("Search Android settings for Health Connect.");}
        });
        status=text("Review totals before opening Repflow.",15,orange);status.setSaveEnabled(false);
        send=button("Open encrypted preview in Repflow",v->{
            if(payload==null)return;
            try{
                Intent open=new Intent(Intent.ACTION_VIEW,Uri.parse(SITE+"#rf-health="+Uri.encode(payload)));
                open.setPackage("com.android.chrome");startActivity(open);
            }catch(Exception e){status.append("\nChrome is unavailable. Save the file and import it instead.");}
        });
        download=button("Save encrypted file",v->{
            if(payload!=null)startActivityForResult(new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                .setType("application/json").putExtra(Intent.EXTRA_TITLE,"repflow-health-"+LocalDate.now()+".json"),22);
        });
        results=text("",16,Color.WHITE);results.setSaveEnabled(false);clearPreview();button("Clear preview and code",v->{busy(false);clearPreview();});
        paintSync();
        Intent intent=getIntent();
        if(HealthSync.ACTION.equals(intent.getAction())&&HealthSync.enabled(this)&&
           HealthSync.prefs(this).getString("launch","").equals(intent.getStringExtra("shortcut"))){
            shortcut=true;pendingLaunch=true;
        }
    }
    private void clearPreview(){
        generation++;if(reader!=null)reader.stop();reader=null;
        clearCopiedKey();
        pairingKey=null;pairingId=null;
        pairText.setText("");copyKey.setVisibility(View.GONE);first.setVisibility(View.GONE);timer.removeCallbacks(timeout);
        payload=null;send.setVisibility(View.GONE);download.setVisibility(View.GONE);results.setText("");status.setText("Select the data you want to read.");
    }
    private TextView syncStatus,pairText;
    private Button pair,copyKey,first,launch,pin,daily,stop;
    private String pairingKey,pairingId,clipId;
    private long clearAt;
    private static final String CLIP_ID="io.github.joshuamdot.repflow.health.CLIP_ID";
    private final Runnable clearClip=this::clearCopiedKey;
    private void copyPairingKey(){
        if(pairingKey==null||!HealthSync.id(this).equals(pairingId)){
            clearPreview();paintSync();return;
        }
        try{
            String id=UUID.randomUUID().toString();
            ClipData clip=ClipData.newPlainText("Repflow pairing key",pairingKey);
            PersistableBundle meta=new PersistableBundle();
            meta.putBoolean(ClipDescription.EXTRA_IS_SENSITIVE,true);
            meta.putString(CLIP_ID,id);
            clip.getDescription().setExtras(meta);
            getSystemService(ClipboardManager.class).setPrimaryClip(clip);
            clipId=id;clearAt=SystemClock.elapsedRealtime()+60000L;
            timer.removeCallbacks(clearClip);timer.postDelayed(clearClip,60000L);
            copyKey.setText("Copied · tap to copy again");
        }catch(RuntimeException e){copyKey.setText("Copy failed · retry or type the key");}
    }
    // Android restricts clipboard access while Chrome is in front. Check only
    // our random marker on return, without reading whatever the user copied.
    private void clearCopiedKey(){
        if(clipId==null)return;
        clearAt=0;
        if(!hasWindowFocus())return;
        try{
            ClipboardManager manager=getSystemService(ClipboardManager.class);
            ClipDescription current=manager.getPrimaryClipDescription();
            PersistableBundle meta=current==null?null:current.getExtras();
            if(meta!=null&&clipId.equals(meta.getString(CLIP_ID)))manager.clearPrimaryClip();
        }catch(RuntimeException ignored){ /* Android also expires clipboard data. */ }
        clipId=null;timer.removeCallbacks(clearClip);
        copyKey.setText("Copy pairing key");
    }
    @Override public void onWindowFocusChanged(boolean focused){
        super.onWindowFocusChanged(focused);
        if(focused&&clipId!=null&&SystemClock.elapsedRealtime()>=clearAt)clearCopiedKey();
    }
    private boolean shortcut,pendingLaunch;
    @Override protected void onPostResume(){
        super.onPostResume();
        if(pendingLaunch&&!isFinishing()){pendingLaunch=false;startSync(false);}
    }
    private int requestedMask;
    private void paintSync(){
        SharedPreferences p=HealthSync.prefs(this);
        boolean enabled=HealthSync.enabled(this),scheduled=p.getBoolean("daily",false);
        for(Button b:new Button[]{launch,pin,daily,stop})b.setVisibility(enabled?View.VISIBLE:View.GONE);
        pair.setVisibility(enabled?View.GONE:View.VISIBLE);
        daily.setText(scheduled?"Turn off daily refresh":"Enable daily refresh");
        if(!enabled){syncStatus.setText("Automatic sync off");return;}
        int mask=p.getInt("mask",0);
        List<String> names=new ArrayList<>();
        for(int i=0;i<choices.length;i++)if((mask&(1<<i))!=0)names.add(HealthReader.labels[i]);
        long time=p.getLong("time",0);
        String state=scheduled?"Daily refresh scheduled":"Refresh on shortcut launch";
        if(!HealthSync.allowed(this,mask))state="Health Connect access changed. Restore permission or pair again.";
        else if(scheduled&&(!HealthSync.granted(this,HealthSync.BACKGROUND)||p.getBoolean("error",false)))state="Daily read unavailable. Check Samsung Health and background permissions.";
        syncStatus.setText(state+"\n"+String.join(", ",names)+(time>0?"\nDaily snapshot · "+java.text.DateFormat.getDateTimeInstance().format(new Date(time)):""));
    }
    private void confirmPair(){
        clearPreview();requestedMask=0;
        List<String> need=new ArrayList<>(),selected=new ArrayList<>();
        for(int i=0;i<choices.length;i++)if(choices[i].isChecked()){
            requestedMask|=1<<i;selected.add(HealthReader.labels[i]);
            String name=prefix+HealthReader.permissions[i];if(!HealthSync.granted(this,name))need.add(name);
        }
        if(requestedMask==0){syncStatus.setText("Choose at least one category.");return;}
        if(choices[4].isChecked()&&!choices[3].isChecked()){syncStatus.setText("Select heart rate with exercise times.");return;}
        new AlertDialog.Builder(this).setTitle("Pair with Repflow on this phone?")
          .setMessage(String.join(", ",selected)+"\n\nOpening Repflow Sync will read these categories and send encrypted daily totals to your Chrome profile. The address may stay in browser history. Keep your pairing key private. You can stop at any time. Daily reads are optional.")
          .setNegativeButton("Cancel",null).setPositiveButton("Pair",(d,w)->{
              Runnable proceed=()->{if(need.isEmpty())finishPair();else requestPermissions(need.toArray(new String[0]),31);};
              if(protectedRead())verifyOwner(proceed);else proceed.run();
          }).show();
    }
    private void finishPair(){
        if(!HealthSync.allowed(this,requestedMask)){syncStatus.setText("Allow the selected categories or remove any unavailable choices.");return;}
        generation++;final int mask=requestedMask;
        busy(true);syncStatus.setText("Creating a device key…");
        try{
            String code=HealthSync.pair(this,mask);
            paintSync();
            pairingKey=code;pairingId=HealthSync.id(this);
            pairText.setText("Copy the key, then tap Continue and paste it into Repflow. Type it instead if your clipboard is shared.\n\n"+code.replaceAll("(.{4})(?!$)","$1 ")+"\n\nKeep this key private. Return here after pairing to add the shortcut.");
            copyKey.setText("Copy pairing key");copyKey.setVisibility(View.VISIBLE);
            first.setVisibility(View.VISIBLE);
            first.post(()->body.requestRectangleOnScreen(new android.graphics.Rect(0,pairText.getTop(),body.getWidth(),first.getBottom())));
        }catch(Exception e){HealthSync.disable(this);paintSync();syncStatus.setText("Android Keystore unavailable. Use manual import.");}
        busy(false);
    }
    private void toggleDaily(){
        if(HealthSync.prefs(this).getBoolean("daily",false)){HealthSync.cancelDaily(this);paintSync();return;}
        if(protectedRead()){syncStatus.setText("Daily refresh stays off when every read needs verification. The shortcut still works.");return;}
        new AlertDialog.Builder(this).setTitle("Allow daily reads?")
          .setMessage("Android schedules a daily refresh even when the app is closed. Only the latest encrypted snapshot is kept here. The shortcut imports it into Repflow if a fresh read is unavailable. Android may delay jobs.")
          .setNegativeButton("Cancel",null).setPositiveButton("Allow",(d,w)->{
              if(HealthSync.granted(this,HealthSync.BACKGROUND))enableDaily();
              else requestPermissions(new String[]{HealthSync.BACKGROUND},32);
          }).show();
    }
    private void enableDaily(){
        boolean ok=HealthSync.schedule(this);paintSync();
        if(!ok)syncStatus.setText("Daily access unavailable. Check Health Connect background permission. The shortcut still refreshes on launch.");
    }
    private void pinShortcut(){
        ShortcutManager sm=getSystemService(ShortcutManager.class);
        Intent i=new Intent(this,HealthActivity.class).setAction(HealthSync.ACTION)
          .putExtra("shortcut",HealthSync.prefs(this).getString("launch",""));
        try{
            ShortcutInfo s=new ShortcutInfo.Builder(this,"repflow-sync").setShortLabel("Repflow Sync")
                .setIcon(Icon.createWithResource(this,getApplicationInfo().icon)).setIntent(i).build();
            sm.updateShortcuts(Collections.singletonList(s));
            if(sm.isRequestPinShortcutSupported()&&sm.requestPinShortcut(s,null))return;
        }catch(RuntimeException ignored){}
        syncStatus.setText("Shortcut unavailable on this launcher. Use Sync and open Repflow here.");
    }
    private final Runnable timeout=()->{
        generation++;if(reader!=null)reader.stop();busy(false);openCached("Read timed out.");
    };
    private void startSync(boolean pairing){
        if(!HealthSync.enabled(this))return;
        if(!pairing)clearPreview();
        Runnable run=()->refresh(pairing);
        if(protectedRead())verifyOwner(run);else run.run();
    }
    private void refresh(boolean pairing){
        final String link=HealthSync.id(this);
        final int mask=HealthSync.prefs(this).getInt("mask",0);
        if(!HealthSync.allowed(this,mask)){paintSync();if(shortcut)openSite("");return;}
        final int id=++generation;
        busy(true);syncStatus.setText("Refreshing Samsung Health…");
        timer.postDelayed(timeout,20000);
        reader=new HealthReader(this,(rows,issue)->{
            if(id!=generation)return;
            if(!pairing&&rows.length()==0){timer.removeCallbacks(timeout);busy(false);openCached("No new readings.");return;}
            long now=System.currentTimeMillis();
            new Thread(()->{
                try{
                    String box=HealthSync.seal(this,link,mask,rows,now);
                    runOnUiThread(()->{
                        if(id!=generation||isDestroyed()||!link.equals(HealthSync.id(this)))return;
                        timer.removeCallbacks(timeout);busy(false);paintSync();
                        if(!HealthSync.allowed(this,mask))return;
                        if(!issue.isEmpty())syncStatus.append("\n"+issue);
                        openSite((pairing?"#rf-pair=":"#rf-sync=")+Uri.encode(box));
                    });
                }catch(Exception ex){
                    runOnUiThread(()->{if(id==generation){timer.removeCallbacks(timeout);busy(false);syncStatus.setText("Could not encrypt. Stop sync and pair again.");}});
                }
            }).start();
        });
        reader.read(HealthSync.flags(mask));
    }
    private void openCached(String message){
        SharedPreferences p=HealthSync.prefs(this);
        long age=System.currentTimeMillis()-p.getLong("time",0);
        String cached=p.getString("cache","");
        boolean ok=p.getBoolean("daily",false)&&HealthSync.granted(this,HealthSync.BACKGROUND)&&!protectedRead()
            &&HealthSync.allowed(this,p.getInt("mask",0))&&age>=0&&age<172800000L&&!cached.isEmpty();
        syncStatus.setText(message+(ok?" Opening the last daily snapshot.":" No readings imported."));
        if(ok)openSite("#rf-sync="+Uri.encode(cached));else if(shortcut)openSite("");
    }
    private void openSite(String fragment){
        if(isFinishing()||isDestroyed())return;
        try{
            Intent open=new Intent(Intent.ACTION_VIEW,Uri.parse(SITE+fragment)).setPackage("com.android.chrome");
            open.putExtra(android.provider.Browser.EXTRA_APPLICATION_ID,getPackageName());
            open.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            startActivity(open);if(shortcut)finish();
        }catch(Exception ex){syncStatus.setText("Chrome unavailable. Use a manual encrypted file instead.");}
    }
    private void request(){
        clearPreview();List<String> need=new ArrayList<>();boolean requested=false;
        for(int i=0;i<choices.length;i++)if(choices[i].isChecked()){
            requested=true;String key=prefix+HealthReader.permissions[i];
            if(checkSelfPermission(key)!=PackageManager.PERMISSION_GRANTED)need.add(key);
        }
        if(!requested){status.setText("Choose at least one category.");return;}
        if(choices[4].isChecked()&&!choices[3].isChecked()){status.setText("Exercise times require heart rate. Choose both or untick exercise times.");return;}
        if(need.isEmpty())fetch();else requestPermissions(need.toArray(new String[0]),21);
    }
    @Override public void onRequestPermissionsResult(int code,String[] permissions,int[] grants){
        super.onRequestPermissionsResult(code,permissions,grants);
        if(code==21)fetch();
        if(code==31)finishPair();
        if(code==32)enableDaily();
    }
    private void busy(boolean running){
        for(Button b:new Button[]{read,bio,pair,copyKey,first,launch,daily,pin})b.setEnabled(!running);
        for(CheckBox c:choices)c.setEnabled(!running);
    }
    private void fetch(){
        clearPreview();int id=generation;
        boolean[] on=new boolean[choices.length];List<String> denied=new ArrayList<>();
        for(int i=0;i<on.length;i++){
            on[i]=choices[i].isChecked()&&checkSelfPermission(prefix+HealthReader.permissions[i])==PackageManager.PERMISSION_GRANTED;
            if(!on[i]&&choices[i].isChecked())denied.add(HealthReader.labels[i]);
        }
        busy(true);status.setText("Reading Samsung Health…");
        reader=new HealthReader(this,(list,info)->{
            if(id!=generation)return;
            String message=info+(denied.isEmpty()?"":" Not granted · "+String.join(", ",denied)+".");
            if(list.length()==0){busy(false);status.setText(message+" No data. Check permissions and Samsung Health sync.");return;}
            try{
                StringBuilder display=new StringBuilder();
                String[] keys={"steps","minutes","light","deep","rem","resting","pulse","workBpm","kg","active","km"};
                String[] titles={"steps","sleep min","light min","deep min","REM min","rest bpm","mean bpm","workout bpm","kg","active kcal","km"};
                for(int i=list.length()-1;i>=0;i--){
                    JSONObject row=list.getJSONObject(i);
                    display.append(row.getString("date")).append("\n");
                    for(int j=0;j<keys.length;j++)if(row.has(keys[j]))display.append(row.get(keys[j])).append(" ").append(titles[j]).append("   ");
                    display.append("\n\n");
                }
                String raw=new JSONObject().put("repflowHealth",1).put("rows",list).toString();
                status.setText("Encrypting…");
                new Thread(()->{
                    try{
                        String[] output=HealthReader.sealed(raw);
                        runOnUiThread(()->{
                            if(id!=generation||isDestroyed())return;
                            busy(false);payload=output[1];results.setText(display.toString());
                            status.setText(message+" Review "+list.length()+" days below. Today may be incomplete. Enter this transfer code in Repflow.\n\n"+output[0].replaceAll("(.{4})(?!$)","$1 ")+"\n\nKeep the code separate from the file. This preview clears after five minutes away.");
                            send.setVisibility(View.VISIBLE);download.setVisibility(View.VISIBLE);
                        });
                    }catch(Exception ex){runOnUiThread(()->{if(id==generation){busy(false);status.setText("Could not encrypt. No data sent.");}});}
                }).start();
            }catch(JSONException ex){busy(false);status.setText("Unable to prepare data.");}
        });
        reader.read(on);
    }
    private final android.os.Handler timer=new android.os.Handler(android.os.Looper.getMainLooper());
    private final Runnable expire=()->{busy(false);clearPreview();};
    @Override protected void onStop(){
        if(timer.hasCallbacks(timeout)){
            timer.removeCallbacks(timeout);generation++;
            if(reader!=null)reader.stop();
            busy(false);paintSync();
        }
        super.onStop();timer.removeCallbacks(expire);timer.postDelayed(expire,300000L);
    }
    @Override protected void onStart(){super.onStart();timer.removeCallbacks(expire);}
    @Override protected void onDestroy(){
        if(auth!=null)auth.cancel();timer.removeCallbacksAndMessages(null);generation++;if(reader!=null)reader.stop();payload=null;super.onDestroy();
    }
    @Override protected void onActivityResult(int request,int code,Intent data){
        super.onActivityResult(request,code,data);
        if(request!=22||code!=RESULT_OK||data==null||data.getData()==null||payload==null)return;
        try(OutputStream out=getContentResolver().openOutputStream(data.getData())){
            out.write(payload.getBytes(StandardCharsets.UTF_8));status.append("\nSaved. Import in More → Samsung Health.");
        }catch(Exception e){status.append("\nCould not save this file.");}
    }
}
