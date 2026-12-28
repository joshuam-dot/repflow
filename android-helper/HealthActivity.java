package io.github.joshuamdot.repflow.health;

import android.app.Activity;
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
    private static final String STEPS = "android.permission.health.READ_STEPS";
    private static final String SLEEP = "android.permission.health.READ_SLEEP";
    private static final String SITE = "https://joshuam-dot.github.io/repflow/";
    private final Map<String, long[]> days = new TreeMap<>();
    private final List<String> errors = new ArrayList<>();
    private LinearLayout body;
    private TextView status, results;
    private Button read, send, download;
    private CheckBox steps, sleep;
    private String payload;
    private int pending;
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
        CheckBox v=new CheckBox(this);v.setText(title);v.setChecked(true);body.addView(v);
        v.setOnCheckedChangeListener((box,on)->clearPreview());return v;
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
        text("Allow Samsung Health to write steps and sleep in Health Connect. Open Samsung Health to sync your watch first.",16,light);
        text("Privacy",19,Color.WHITE);
        text("Reads selected Samsung totals for the last 14 days only when you tap Read. No internet access, background polling, analytics or writes to Health Connect. Revoke access in Android settings at any time.",15,light);
        text("The preview stays in memory. Open in Repflow passes totals to Chrome in a link fragment. It may appear in browser history. Save a file instead to avoid a link. Imported values stay on this device unless you include them in an encrypted transfer.",14,light);
        steps=toggle("Steps · local calendar days");
        sleep=toggle("Sleep · noon to noon, labelled by end day");
        read=button("Read Health Connect",v->request());
        button("Open Health Connect settings",v->{
            try{startActivity(new Intent("android.health.connect.action.HEALTH_HOME_SETTINGS"));}
            catch(Exception e){status.setText("Search Android settings for Health Connect.");}
        });
        status=text("Review totals before opening Repflow.",15,orange);
        send=button("Open in Repflow",v->{
            if(payload==null)return;
            try{
                Intent open=new Intent(Intent.ACTION_VIEW,Uri.parse(SITE+"#rf-health="+Uri.encode(payload)));
                open.setPackage("com.android.chrome");startActivity(open);
            }catch(Exception e){status.setText("Chrome is unavailable. Save the file and import it from Repflow instead.");}
        });
        download=button("Save local JSON file",v->{
            if(payload!=null)startActivityForResult(new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                .setType("application/json").putExtra(Intent.EXTRA_TITLE,"repflow-health-"+LocalDate.now()+".json"),22);
        });
        results=text("",16,Color.WHITE);clearPreview();
    }
    private void clearPreview(){
        days.clear();errors.clear();payload=null;send.setVisibility(View.GONE);download.setVisibility(View.GONE);results.setText("");
    }
    private void request(){
        clearPreview();List<String> need=new ArrayList<>();
        if(!steps.isChecked()&&!sleep.isChecked()){status.setText("Select steps or sleep.");return;}
        if(steps.isChecked()&&!granted(STEPS))need.add(STEPS);
        if(sleep.isChecked()&&!granted(SLEEP))need.add(SLEEP);
        if(need.isEmpty())fetch();else requestPermissions(need.toArray(new String[0]),21);
    }
    private boolean granted(String permission){return checkSelfPermission(permission)==PackageManager.PERMISSION_GRANTED;}
    @Override public void onRequestPermissionsResult(int code,String[] permissions,int[] grants){
        super.onRequestPermissionsResult(code,permissions,grants);if(code==21)fetch();
    }
    private void fetch(){
        clearPreview();status.setText("Reading Samsung Health…");
        boolean s=steps.isChecked()&&granted(STEPS),h=sleep.isChecked()&&granted(SLEEP);
        if(steps.isChecked()&&!s)errors.add("Steps access not granted.");
        if(sleep.isChecked()&&!h)errors.add("Sleep access not granted.");
        pending=(s?1:0)+(h?1:0);
        if(pending==0){status.setText("Allow the selected permissions under Health Connect → App permissions.");return;}
        read.setEnabled(false);steps.setEnabled(false);sleep.setEnabled(false);
        if(s)query(StepsRecord.STEPS_COUNT_TOTAL,0);
        if(h)query(SleepSessionRecord.SLEEP_DURATION_TOTAL,1);
    }
    private void query(AggregationType<Long> metric,int index){
        LocalDateTime end=LocalDate.now().plusDays(1).atStartOfDay().minusHours(index==0?0:12);
        try{
            LocalTimeRangeFilter filter=new LocalTimeRangeFilter.Builder().setStartTime(end.minusDays(14)).setEndTime(end).build();
            AggregateRecordsRequest<Long> request=new AggregateRecordsRequest.Builder<Long>(filter).addAggregationType(metric)
                .addDataOriginsFilter(new DataOrigin.Builder().setPackageName("com.sec.android.app.shealth").build()).build();
            getSystemService(HealthConnectManager.class).aggregateGroupByPeriod(request,Period.ofDays(1),getMainExecutor(),
             new OutcomeReceiver<List<AggregateRecordsGroupedByPeriodResponse<Long>>,HealthConnectException>(){
                public void onResult(List<AggregateRecordsGroupedByPeriodResponse<Long>> rows){
                    for(AggregateRecordsGroupedByPeriodResponse<Long> row:rows){
                        Long n=row.get(metric);if(n==null||n<0||index==1&&(n==0||n>86400000L))continue;
                        String date=row.getStartTime().toLocalDate().plusDays(index).toString();
                        days.computeIfAbsent(date,k->new long[]{-1,-1})[index]=n;
                    }
                    finishQuery();
                }
                public void onError(HealthConnectException e){failure(index);}
             });
        }catch(RuntimeException e){failure(index);}
    }
    private void failure(int index){errors.add((index==0?"Steps":"Sleep")+" unavailable. Check permission and Samsung Health sync.");finishQuery();}
    private void finishQuery(){
        if(--pending!=0||isFinishing()||isDestroyed())return;
        read.setEnabled(true);steps.setEnabled(true);sleep.setEnabled(true);
        String info=String.join(" ",errors);
        if(days.isEmpty()){status.setText(info+" No Samsung records found. Check sync and try again.");return;}
        try{
            JSONArray rows=new JSONArray();StringBuilder display=new StringBuilder();
            for(Map.Entry<String,long[]> e:days.entrySet()){
                long[] n=e.getValue();JSONObject row=new JSONObject().put("date",e.getKey());
                String line=e.getKey();
                if(n[0]>=0){row.put("steps",n[0]);line+="   "+n[0]+" steps";}
                if(n[1]>=0){long minutes=Math.round(n[1]/60000.0);row.put("minutes",minutes);line+="   "+minutes/60+"h "+minutes%60+"m";}
                display.insert(0,line+"\n\n");rows.put(row);
            }
            payload=new JSONObject().put("repflowHealth",1).put("rows",rows).toString();
            results.setText(display.toString());status.setText(info+" Review "+rows.length()+" days. Today may be incomplete.");
            send.setVisibility(View.VISIBLE);download.setVisibility(View.VISIBLE);
        }catch(JSONException e){status.setText("Unable to prepare totals.");}
    }
    @Override protected void onActivityResult(int request,int code,Intent data){
        super.onActivityResult(request,code,data);
        if(request!=22||code!=RESULT_OK||data==null||data.getData()==null||payload==null)return;
        try(OutputStream out=getContentResolver().openOutputStream(data.getData())){
            out.write(payload.getBytes(StandardCharsets.UTF_8));status.setText("Saved. In Repflow choose More → Samsung Health. Keep the file private.");
        }catch(Exception e){status.setText("Could not save this file.");}
    }
}
