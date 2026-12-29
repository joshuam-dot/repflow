package io.github.joshuamdot.repflow.health;

import android.content.Context;
import android.health.connect.*;
import android.health.connect.datatypes.*;
import android.os.OutcomeReceiver;
import android.util.Base64;
import java.nio.charset.StandardCharsets;
import java.security.SecureRandom;
import java.time.*;
import java.util.*;
import java.util.function.*;
import javax.crypto.*;
import javax.crypto.spec.*;
import org.json.*;

// The caller supplies only the categories selected and granted for this read.
final class HealthReader {
    static final String[] permissions={"READ_STEPS","READ_SLEEP","READ_RESTING_HEART_RATE","READ_HEART_RATE","READ_EXERCISE","READ_WEIGHT","READ_ACTIVE_CALORIES_BURNED","READ_DISTANCE"};
    static final String[] labels={"Steps","Sleep and stages · noon to noon","Resting heart rate","Heart rate","Exercise times for workout heart rate","Weight","Active calories","Distance"};
    private final Context app;
    private final HealthConnectManager manager;
    private final DataOrigin samsung=new DataOrigin.Builder().setPackageName("com.sec.android.app.shealth").build();
    private final SortedMap<String,JSONObject> rows=new TreeMap<>();
    private final Set<String> issues=new LinkedHashSet<>();
    private final LocalDate today=LocalDate.now();
    private final BiConsumer<JSONArray,String> callback;
    private final Queue<Runnable> jobs=new ArrayDeque<>();
    private boolean stopped;
    HealthReader(Context app,BiConsumer<JSONArray,String> callback){
        this.app=app;manager=app.getSystemService(HealthConnectManager.class);this.callback=callback;
    }
    void stop(){stopped=true;jobs.clear();rows.clear();longest.clear();workouts.clear();}
    private void set(LocalDate d,String key,double v){
        if(stopped||!Double.isFinite(v)||v<0||d.isAfter(today)||d.isBefore(today.minusDays(13)))return;
        try{rows.computeIfAbsent(d.toString(),k->new JSONObject()).put(key,Math.round(v*100.0)/100.0);}
        catch(JSONException e){issues.add("One invalid value omitted.");}
    }
    private LocalTimeRangeFilter period(boolean sleep){
        LocalDateTime end=today.plusDays(1).atStartOfDay().minusHours(sleep?12:0);
        return new LocalTimeRangeFilter.Builder().setStartTime(end.minusDays(14)).setEndTime(end).build();
    }
    void read(boolean[] on){
        if(on[0])daily(StepsRecord.STEPS_COUNT_TOTAL,"steps",false,x->x);
        if(on[1]){
            daily(SleepSessionRecord.SLEEP_DURATION_TOTAL,"minutes",true,x->Math.round(x/60000.0));
            jobs.add(()->sessions(SleepSessionRecord.class,true,"sleep stages",this::stages,-1,0));
        }
        if(on[2])daily(RestingHeartRateRecord.BPM_AVG,"resting",false,x->x);
        if(on[3])daily(HeartRateRecord.BPM_AVG,"pulse",false,x->x);
        if(on[3]&&on[4])jobs.add(()->sessions(ExerciseSessionRecord.class,false,"exercise sessions",this::exercise,-1,0));
        if(on[5])daily(WeightRecord.WEIGHT_AVG,"kg",false,x->x.getInGrams()/1000.0);
        if(on[6])daily(ActiveCaloriesBurnedRecord.ACTIVE_CALORIES_TOTAL,"active",false,x->x.getInCalories()/1000.0);
        if(on[7])daily(DistanceRecord.DISTANCE_TOTAL,"km",false,x->x.getInMeters()/1000.0);
        next();
    }
    private void next(){
        if(stopped)return;
        if(!jobs.isEmpty()){jobs.remove().run();return;}
        JSONArray list=new JSONArray();
        for(Map.Entry<String,JSONObject> e:rows.entrySet())try{list.put(e.getValue().put("date",e.getKey()));}catch(JSONException ignored){}
        callback.accept(list,String.join(" ",issues));
    }
    private void failure(String name){issues.add("Unavailable · "+name+".");next();}
    private <T> void daily(AggregationType<T> type,String key,boolean sleep,ToDoubleFunction<T> value){
        jobs.add(()->{
            try{
                AggregateRecordsRequest<T> request=new AggregateRecordsRequest.Builder<T>(period(sleep)).addAggregationType(type).addDataOriginsFilter(samsung).build();
                manager.aggregateGroupByPeriod(request,Period.ofDays(1),app.getMainExecutor(),new OutcomeReceiver<List<AggregateRecordsGroupedByPeriodResponse<T>>,HealthConnectException>(){
                    public void onResult(List<AggregateRecordsGroupedByPeriodResponse<T>> data){
                        for(AggregateRecordsGroupedByPeriodResponse<T> row:data){
                            T x=row.get(type);if(x==null)continue;
                            double n=value.applyAsDouble(x);
                            if(sleep&&(n<=0||n>1440))continue;
                            set(row.getStartTime().toLocalDate().plusDays(sleep?1:0),key,n);
                        }
                        next();
                    }
                    public void onError(HealthConnectException ex){failure(key);}
                });
            }catch(RuntimeException e){failure(key);}
        });
    }
    private <T extends android.health.connect.datatypes.Record> void sessions(Class<T> cls,boolean sleep,String label,Consumer<T> use,long token,int page){
        try{
            ReadRecordsRequestUsingFilters.Builder<T> b=new ReadRecordsRequestUsingFilters.Builder<T>(cls).setTimeRangeFilter(period(sleep)).addDataOrigins(samsung).setPageSize(100);
            if(token!=-1)b.setPageToken(token);
            manager.readRecords(b.build(),app.getMainExecutor(),new OutcomeReceiver<ReadRecordsResponse<T>,HealthConnectException>(){
                public void onResult(ReadRecordsResponse<T> data){
                    if(stopped)return;
                    for(T row:data.getRecords())use.accept(row);
                    long nextToken=data.getNextPageToken();
                    if(nextToken!=-1&&page<4){sessions(cls,sleep,label,use,nextToken,page+1);return;}
                    if(nextToken!=-1)issues.add("Partial "+label+".");
                    next();
                }
                public void onError(HealthConnectException ex){failure(label);}
            });
        }catch(RuntimeException e){failure(label);}
    }
    private final Map<String,Long> longest=new HashMap<>();
    private void stages(SleepSessionRecord r){
        LocalDate d=r.getEndTime().atZone(ZoneId.systemDefault()).toLocalDate();
        long len=Duration.between(r.getStartTime(),r.getEndTime()).toMinutes();
        if(len<=longest.getOrDefault("sleep"+d,0L)||r.getStages().isEmpty())return;
        long[] totals=new long[3];
        for(SleepSessionRecord.Stage stage:r.getStages()){
            int i=stage.getType()-SleepSessionRecord.StageType.STAGE_TYPE_SLEEPING_LIGHT;
            if(i>=0&&i<3)totals[i]+=Duration.between(stage.getStartTime(),stage.getEndTime()).getSeconds();
        }
        if(totals[0]+totals[1]+totals[2]==0)return;
        longest.put("sleep"+d,len);
        String[] labels={"light","deep","rem"};
        for(int i=0;i<3;i++)set(d,labels[i],Math.round(totals[i]/60.0));
    }
    private final Map<LocalDate,ExerciseSessionRecord> workouts=new HashMap<>();
    private void exercise(ExerciseSessionRecord r){
        LocalDate d=r.getStartTime().atZone(ZoneId.systemDefault()).toLocalDate();
        long len=Duration.between(r.getStartTime(),r.getEndTime()).toMinutes();
        if(len<=longest.getOrDefault("work"+d,0L))return;
        if(!workouts.containsKey(d))jobs.add(()->pulse(d,workouts.get(d)));
        longest.put("work"+d,len);workouts.put(d,r);
    }
    private void pulse(LocalDate d,ExerciseSessionRecord r){
        try{
            TimeInstantRangeFilter time=new TimeInstantRangeFilter.Builder().setStartTime(r.getStartTime()).setEndTime(r.getEndTime()).build();
            AggregateRecordsRequest<Long> req=new AggregateRecordsRequest.Builder<Long>(time).addAggregationType(HeartRateRecord.BPM_AVG).addDataOriginsFilter(samsung).build();
            manager.aggregate(req,app.getMainExecutor(),new OutcomeReceiver<AggregateRecordsResponse<Long>,HealthConnectException>(){
                public void onResult(AggregateRecordsResponse<Long> result){Long hr=result.get(HeartRateRecord.BPM_AVG);if(hr!=null)set(d,"workBpm",hr);next();}
                public void onError(HealthConnectException ex){failure("workout heart rate");}
            });
        }catch(RuntimeException e){failure("workout heart rate");}
    }
    private static String b64(byte[] bytes){return Base64.encodeToString(bytes,Base64.NO_WRAP);}
    static String autoPacket(SecretKey key,String id,int mask,JSONArray rows,long time)throws Exception{
        String raw=new JSONObject().put("repflowHealth",1).put("rows",rows).put("mask",mask).put("time",time).toString();
        Cipher cipher=Cipher.getInstance("AES/GCM/NoPadding");
        cipher.init(Cipher.ENCRYPT_MODE,key);
        cipher.updateAAD(("repflow-sync-v1/"+id).getBytes(StandardCharsets.UTF_8));
        byte[] encrypted=cipher.doFinal(raw.getBytes(StandardCharsets.UTF_8));
        return new JSONObject().put("rfAuto",1).put("id",id)
            .put("iv",Base64.encodeToString(cipher.getIV(),Base64.NO_WRAP))
            .put("payload",Base64.encodeToString(encrypted,Base64.NO_WRAP)).toString();
    }
    static String[] sealed(String text) throws Exception{
        SecureRandom random=new SecureRandom();
        StringBuilder code=new StringBuilder();
        for(int i=0;i<16;i++)code.append(random.nextInt(10));
        byte[] salt=new byte[16],iv=new byte[12];random.nextBytes(salt);random.nextBytes(iv);
        PBEKeySpec spec=new PBEKeySpec(code.toString().toCharArray(),salt,600000,256);
        byte[] key=SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256").generateSecret(spec).getEncoded();spec.clearPassword();
        Cipher cipher=Cipher.getInstance("AES/GCM/NoPadding");
        cipher.init(Cipher.ENCRYPT_MODE,new SecretKeySpec(key,"AES"),new GCMParameterSpec(128,iv));
        Arrays.fill(key,(byte)0);
        byte[] bytes=cipher.doFinal(text.getBytes(StandardCharsets.UTF_8));
        JSONObject data=new JSONObject().put("rfSealed",1).put("salt",b64(salt)).put("iv",b64(iv)).put("payload",b64(bytes));
        return new String[]{code.toString(),data.toString()};
    }
}
