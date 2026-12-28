package io.github.joshuamdot.repflow.health;

import android.app.Activity;
import android.hardware.biometrics.BiometricManager;
import android.hardware.biometrics.BiometricPrompt;
import android.os.CancellationSignal;
import android.content.Intent;
import android.content.pm.PackageManager;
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
    private boolean protectedRead(){return getPreferences(MODE_PRIVATE).getBoolean("protect",false);}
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
        text("REPFLOW    /    ANDROID",14,orange).setTypeface(Typeface.DEFAULT_BOLD);
        text("Samsung Health",28,Color.WHITE).setTypeface(Typeface.DEFAULT_BOLD);
        text("Allow Samsung Health to write the categories you select in Health Connect. Open Samsung Health to sync your watch first.",16,light);
        text("Privacy",19,Color.WHITE);
        text("Reads selected Samsung summaries for the last 14 days only when you tap Read. No internet access, background polling, analytics or writes to Health Connect. Revoke access in Android settings at any time.",15,light);
        text("The preview stays in memory. Transfers are encrypted with a fresh code. Keep it private. Links may remain in Chrome history. Data you approve is saved locally in Repflow. Personal cloud copies require separate opt-in. No data is sold or used for advertising.",14,light);
        text("Averages are daily. Workout pulse and sleep stages use the longest available session per day. Turn on both heart rate and exercise times to see workout pulse.",14,light);
        for(int i=0;i<choices.length;i++){choices[i]=toggle(HealthReader.labels[i]);if(i<2)choices[i].setChecked(true);}
        bio=button("",v->{
            clearPreview();
            verifyOwner(()->{getPreferences(MODE_PRIVATE).edit().putBoolean("protect",!protectedRead()).apply();paintBio();});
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
    }
    private void clearPreview(){
        generation++;if(reader!=null)reader.stop();reader=null;
        payload=null;send.setVisibility(View.GONE);download.setVisibility(View.GONE);results.setText("");status.setText("Select the data you want to read.");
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
        super.onRequestPermissionsResult(code,permissions,grants);if(code==21)fetch();
    }
    private void busy(boolean running){read.setEnabled(!running);bio.setEnabled(!running);for(CheckBox c:choices)c.setEnabled(!running);}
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
        super.onStop();timer.removeCallbacks(expire);timer.postDelayed(expire,300000L);
    }
    @Override protected void onStart(){super.onStart();timer.removeCallbacks(expire);}
    @Override protected void onDestroy(){
        if(auth!=null)auth.cancel();timer.removeCallbacks(expire);generation++;if(reader!=null)reader.stop();payload=null;super.onDestroy();
    }
    @Override protected void onActivityResult(int request,int code,Intent data){
        super.onActivityResult(request,code,data);
        if(request!=22||code!=RESULT_OK||data==null||data.getData()==null||payload==null)return;
        try(OutputStream out=getContentResolver().openOutputStream(data.getData())){
            out.write(payload.getBytes(StandardCharsets.UTF_8));status.append("\nSaved. Import in More → Samsung Health.");
        }catch(Exception e){status.append("\nCould not save this file.");}
    }
}
