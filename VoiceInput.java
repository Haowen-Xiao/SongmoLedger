package cn.weiye.ledger;

import android.Manifest;
import android.content.pm.PackageManager;
import android.media.*;
import android.os.*;
import java.io.*;
import java.util.Arrays;
import java.util.zip.*;
import org.json.JSONObject;
import org.vosk.Model;
import org.vosk.Recognizer;

// Only the foreground form may own a recording. Speech stays in a bounded RAM buffer.
final class VoiceInput {
 static final int REQUEST=82, RATE=16000, LIMIT=60;
 private final Main owner;
 private final Handler ui=new Handler(Looper.getMainLooper());
 private Session active;
 private int awaiting;
 private boolean resumed;
 VoiceInput(Main owner){this.owner=owner;}
 void resume(){resumed=true;}
 void pause(){
  resumed=false;
  if(active!=null)cancel(active.id,"已停止听写，录音已丢弃");
 }
 void background(){
  if(awaiting!=0)cancel(awaiting,"请回到表单重新开始听写");
 }
 void report(int id,String state,String text){
  owner.js("voiceUpdate("+id+","+JSONObject.quote(state)+","+JSONObject.quote(text)+")");
 }
 void start(int id){
  if(id<=0)return;
  if(active!=null||awaiting!=0||!resumed||owner.gate.locked()){
   report(id,"error","请回到表单后重试");return;
  }
  if(owner.checkSelfPermission(Manifest.permission.RECORD_AUDIO)!=PackageManager.PERMISSION_GRANTED){
   awaiting=id;
   try{owner.requestPermissions(new String[]{Manifest.permission.RECORD_AUDIO},REQUEST);}
   catch(RuntimeException e){awaiting=0;denied(id);}
   return;
  }
  active=new Session(id);new Thread(active,"Mandarin").start();
 }
 void permission(int[] grants){
  int id=awaiting;awaiting=0;
  if(id==0)return;
  if(grants.length==0||grants[0]!=PackageManager.PERMISSION_GRANTED){denied(id);return;}
  // A permission dialog may deliver its result just before onResume.
  ui.post(()->{if(resumed)start(id);else report(id,"error","权限已允许，请再点一次语音输入");});
 }
 void denied(int id){report(id,"denied","麦克风权限未开启。请在应用权限中允许使用麦克风。");}
 void cancel(int id,String reason){
  if(awaiting==id)awaiting=0;
  if(active!=null&&active.id==id){
   active.cancel=true;active.finish=true;active=null;
  }
  if(!reason.isEmpty())report(id,"error",reason);
 }
 void finish(int id){if(active!=null&&active.id==id)active.finish=true;}
 private static synchronized File unpack(Main owner)throws IOException{
  File root=owner.getNoBackupFilesDir(),dir=new File(root,"mandarin-0.22");
  if(dir.isDirectory())return dir;
  if(root.getUsableSpace()<100L*1024*1024)throw new IOException("space");
  File tmp=new File(root,"mandarin-install");
  String prefix="vosk-model-small-cn-0.22/";
  try(ZipInputStream zip=new ZipInputStream(new BufferedInputStream(owner.getAssets().open("mandarin.zip")))){
   for(ZipEntry e;(e=zip.getNextEntry())!=null;){
    if(e.isDirectory())continue;
    if(!e.getName().startsWith(prefix))throw new IOException("model");
    File dest=new File(tmp,e.getName().substring(prefix.length()));
    if(!dest.getCanonicalPath().startsWith(tmp.getCanonicalPath()+File.separator))throw new IOException("path");
    LedgerStore.directory(tmp);
    File parent=dest.getParentFile();
    if(!parent.isDirectory()&&!parent.mkdirs())throw new IOException("mkdir");
    try(FileOutputStream out=new FileOutputStream(dest)){Main.copy(zip,out,40000000);}
   }
  }
  LedgerStore.atomic(tmp,dir);return dir;
 }
 private final class Session implements Runnable {
  final int id;
  volatile boolean finish,cancel;
  Session(int id){this.id=id;}
  void state(String kind,String text){
   ui.post(()->{
    if(active!=this||cancel)return;
    if(!kind.equals("recording")&&!kind.equals("decoding"))active=null;
    report(id,kind,text);
   });
  }
  int capture(short[] pcm)throws IOException{
   int mono=AudioFormat.CHANNEL_IN_MONO,format=AudioFormat.ENCODING_PCM_16BIT;
   int min=AudioRecord.getMinBufferSize(RATE,mono,format);
   if(min<=0)throw new IOException("format");
   AudioRecord mic=new AudioRecord(MediaRecorder.AudioSource.MIC,RATE,mono,format,Math.max(min*2,RATE));
   int count=0,peak=0,prev=-1;
   try{
    if(cancel||finish)return 0;
    if(mic.getState()!=AudioRecord.STATE_INITIALIZED)throw new IOException("init");
    mic.startRecording();
    if(mic.getRecordingState()!=AudioRecord.RECORDSTATE_RECORDING)throw new IOException("mic");
    long end=SystemClock.elapsedRealtime()+LIMIT*1000L;
    while(!finish&&!cancel&&count<pcm.length&&SystemClock.elapsedRealtime()<end){
     int second=count/RATE;
     if(second!=prev){state("recording","正在听写 · "+second+" / 60 秒");prev=second;}
     int n=mic.read(pcm,count,Math.min(1600,pcm.length-count),AudioRecord.READ_NON_BLOCKING);
     if(n<0)throw new IOException("read");
     if(n==0){SystemClock.sleep(20);continue;}
     for(int i=count;i<count+n;i++)peak=Math.max(peak,Math.abs((int)pcm[i]));
     count+=n;
    }
   }finally{
    try{if(mic.getRecordingState()==AudioRecord.RECORDSTATE_RECORDING)mic.stop();}finally{mic.release();}
   }
   return peak<16?0:count;
  }
  public void run(){
   short[] pcm=null;
   boolean decoding=false;
   try{
    pcm=new short[RATE*LIMIT];
    int count=capture(pcm);
    if(cancel)return;
    if(count<RATE/4){state("error","没有听到声音，请检查系统麦克风开关，靠近手机再试");return;}
    decoding=true;
    state("decoding","正在离线识别，首次使用需要准备模型…");
    File model=unpack(owner);
    if(cancel)return;
    StringBuilder result=new StringBuilder();
    try(Model m=new Model(model.getPath());Recognizer r=new Recognizer(m,RATE)){
     short[] frame=new short[4000];
     for(int pos=0;pos<count&&!cancel;pos+=frame.length){
      int len=Math.min(frame.length,count-pos);
      System.arraycopy(pcm,pos,frame,0,len);
      if(r.acceptWaveForm(frame,len))result.append(new JSONObject(r.getResult()).optString("text"));
     }
     if(cancel)return;
     result.append(new JSONObject(r.getFinalResult()).optString("text"));
    }
    String text=result.toString().replaceAll("\\s+","");
    if(text.isEmpty())state("error","未识别出普通话，请重试或用输入法语音");
    else state("done",text);
   }catch(SecurityException e){state("denied","请在应用权限中允许使用麦克风");}
   catch(Exception|LinkageError|OutOfMemoryError e){
    state("error",decoding?"离线识别失败，请检查可用空间与内存，或使用输入法语音":"麦克风不可用，请检查系统麦克风开关和其他录音应用");
   }finally{if(pcm!=null)Arrays.fill(pcm,(short)0);}
  }
 }
}
