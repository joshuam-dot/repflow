package io.github.joshuamdot.repflow.health;

import android.app.job.*;
import android.content.*;
import android.content.pm.PackageManager;
import android.os.Handler;
import android.os.Looper;
import android.security.keystore.KeyProperties;
import android.security.keystore.KeyProtection;
import java.security.KeyStore;
import java.security.SecureRandom;
import java.util.Arrays;
import java.util.UUID;
import javax.crypto.SecretKey;
import javax.crypto.spec.SecretKeySpec;
import org.json.*;

// Only this service reads Health Connect in the background. No network or UI.
public final class HealthSync extends JobService {
    static final String BACKGROUND="android.permission.health.READ_HEALTH_DATA_IN_BACKGROUND";
    static final String ACTION="io.github.joshuamdot.repflow.health.SYNC";
    private static final int JOB=4204;
    static final String ALIAS="repflow-health-v4";
    static SharedPreferences prefs(Context c){return c.getSharedPreferences("sync",MODE_PRIVATE);}
    static String id(Context c){return prefs(c).getString("id","");}
    static boolean enabled(Context c){return !id(c).isEmpty();}
    static boolean granted(Context c,String name){return c.checkSelfPermission(name)==PackageManager.PERMISSION_GRANTED;}
    static boolean allowed(Context c,int mask){
        if(mask<=0||mask>255)return false;
        for(int i=0;i<HealthReader.permissions.length;i++)
            if((mask&(1<<i))!=0&&!granted(c,"android.permission.health."+HealthReader.permissions[i]))return false;
        return true;
    }
    static boolean[] flags(int mask){
        boolean[] on=new boolean[HealthReader.permissions.length];
        for(int i=0;i<on.length;i++)on[i]=(mask&(1<<i))!=0;
        return on;
    }
    static boolean protectedRead(Context c){
        return c.getSharedPreferences("HealthActivity",MODE_PRIVATE).getBoolean("protect",false);
    }
    private static KeyStore store()throws Exception{
        KeyStore ks=KeyStore.getInstance("AndroidKeyStore");ks.load(null);return ks;
    }
    static void cancelDaily(Context c){
        c.getSystemService(JobScheduler.class).cancel(JOB);
        prefs(c).edit().remove("daily").remove("cache").remove("time").remove("error").commit();
    }
    static void disable(Context c){
        cancelDaily(c);prefs(c).edit().clear().commit();
        try{store().deleteEntry(ALIAS);}catch(Exception ignored){}
    }
    static String pair(Context c,int mask)throws Exception{
        if(!allowed(c,mask))throw new SecurityException();
        disable(c);
        byte[] raw=new byte[16];new SecureRandom().nextBytes(raw);
        try{
            KeyProtection policy=new KeyProtection.Builder(KeyProperties.PURPOSE_ENCRYPT)
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).build();
            store().setEntry(ALIAS,new KeyStore.SecretKeyEntry(new SecretKeySpec(raw,"AES")),policy);
            if(!prefs(c).edit().putString("id",UUID.randomUUID().toString()).putInt("mask",mask)
              .putString("launch",UUID.randomUUID().toString()).commit())throw new Exception();
            StringBuilder pin=new StringBuilder();
            for(byte b:raw)pin.append(String.format(java.util.Locale.ROOT,"%02X",b&255));
            return pin.toString();
        }finally{Arrays.fill(raw,(byte)0);}
    }
    static boolean schedule(Context c){
        if(!enabled(c)||protectedRead(c)||!granted(c,BACKGROUND)||!allowed(c,prefs(c).getInt("mask",0)))return false;
        try{
            JobInfo job=new JobInfo.Builder(JOB,new ComponentName(c,HealthSync.class))
                .setPeriodic(24*60*60*1000L).setPersisted(true).build();
            if(c.getSystemService(JobScheduler.class).schedule(job)!=JobScheduler.RESULT_SUCCESS)return false;
            prefs(c).edit().putBoolean("daily",true).apply();return true;
        }catch(RuntimeException e){return false;}
    }
    static String seal(Context c,String id,int mask,JSONArray rows,long time)throws Exception{
        if(id.isEmpty()||!id.equals(id(c))||!allowed(c,mask))throw new SecurityException();
        SecretKey key=(SecretKey)store().getKey(ALIAS,null);
        return HealthReader.autoPacket(key,id,mask,rows,time);
    }
    private HealthReader reader;
    private final Handler timer=new Handler(Looper.getMainLooper());
    private JobParameters active;
    private boolean permitted(String link,int mask){
        return !link.isEmpty()&&link.equals(id(this))&&prefs(this).getBoolean("daily",false)
          &&!protectedRead(this)&&granted(this,BACKGROUND)&&allowed(this,mask);
    }
    private void clear(){
        timer.removeCallbacksAndMessages(null);if(reader!=null)reader.stop();reader=null;active=null;
    }
    private void finishRead(JobParameters job,String link,int mask,long time,String box){
        if(job!=active)return;
        clear();
        if(permitted(link,mask)){
            SharedPreferences.Editor edit=prefs(this).edit().putBoolean("error",box==null);
            if(box!=null)edit.putString("cache",box).putLong("time",time);
            edit.apply();
        }
        jobFinished(job,false);
    }
    @Override public boolean onStartJob(JobParameters job){
        final String link=id(this);final int mask=prefs(this).getInt("mask",0);
        if(!permitted(link,mask)){prefs(this).edit().putBoolean("error",true).remove("cache").remove("time").apply();return false;}
        active=job;
        timer.postDelayed(()->finishRead(job,link,mask,0,null),90000);
        reader=new HealthReader(this,(rows,info)->{
            if(rows.length()==0||!info.isEmpty()){finishRead(job,link,mask,0,null);return;}
            final long time=System.currentTimeMillis();
            new Thread(()->{
                try{
                    String box=seal(this,link,mask,rows,time);
                    timer.post(()->finishRead(job,link,mask,time,box));
                }catch(Exception e){timer.post(()->finishRead(job,link,mask,0,null));}
            }).start();
        });
        reader.read(flags(mask));return true;
    }
    @Override public boolean onStopJob(JobParameters job){clear();return false;}
    @Override public void onDestroy(){clear();super.onDestroy();}
}
