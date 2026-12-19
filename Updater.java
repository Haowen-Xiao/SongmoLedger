package cn.weiye.ledger;

import android.content.*;
import android.content.pm.*;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import java.io.*;
import java.net.URL;
import java.util.Arrays;
import java.util.concurrent.atomic.AtomicBoolean;
import javax.net.ssl.HttpsURLConnection;
import org.json.JSONObject;

final class Updater {
 private final Main owner;
 private final String current;
 private final File apk;
 private static final AtomicBoolean started=new AtomicBoolean();
 private volatile ReleaseInfo available;
 private volatile boolean busy,manual,cancelled,closed;
 private volatile HttpsURLConnection connection;
 private boolean requesting;
 static final int ACCESS=61,INSTALL=62;
 Updater(Main owner){
  this.owner=owner;
  try{current=owner.getPackageManager().getPackageInfo(owner.getPackageName(),0).versionName;}
  catch(Exception e){throw new IllegalStateException(e);}
  apk=new File(owner.getCacheDir(),"songmo-update.apk");
  if(started.compareAndSet(false,true)){
   apk.delete();
   new File(owner.getCacheDir(),"songmo-update.part").delete();
  }
 }
 String version(){return current;}
 void close(){closed=true;cancel();}
 void cancel(){
  cancelled=true;
  HttpsURLConnection c=connection;
  if(c!=null)new Thread(c::disconnect).start();
 }
 private void emit(String state,String message){
  if(closed)return;
  try{
   JSONObject event=new JSONObject().put("state",state).put("message",message).put("manual",manual);
   ReleaseInfo r=available;
   if(r!=null)event.put("version",r.version).put("notes",r.notes).put("size",r.size);
   owner.js("versionEvent("+event.toString()+")");
  }catch(Exception ignored){}
 }
 private HttpsURLConnection open(String address)throws Exception{
  URL url=new URL(address);
  for(int i=0;i<5;i++){
   if(cancelled||!ReleaseInfo.allowed(url))throw new IOException("rejected redirect");
   HttpsURLConnection c=(HttpsURLConnection)url.openConnection();connection=c;
   c.setConnectTimeout(12000);c.setReadTimeout(25000);c.setUseCaches(false);
   c.setInstanceFollowRedirects(false);c.setRequestProperty("User-Agent","SongmoLedger-Android");
   c.setRequestProperty("Accept-Encoding","identity");
   int code=c.getResponseCode();
   if(code==200)return c;
   String location=c.getHeaderField("Location");c.disconnect();
   if(code<300||code>=400||location==null)throw new IOException("HTTP "+code);
   url=new URL(url,location);
  }
  throw new IOException("redirect limit");
 }
 private void disconnect(){HttpsURLConnection c=connection;connection=null;if(c!=null)c.disconnect();}
 synchronized void check(boolean user){
  if(closed)return;
  if(busy){if(user)manual=true;return;}
  manual=user;busy=true;cancelled=false;available=null;
  new Thread(()->{
   String state="error",message="无法检查版本，请确认可以访问 GitHub 后重试。";
   try{
    HttpsURLConnection c=open(ReleaseInfo.API);
    ByteArrayOutputStream out=new ByteArrayOutputStream();
    try(InputStream in=c.getInputStream()){Main.copy(in,out,1024*1024);}
    ReleaseInfo r=ReleaseInfo.parse(out.toString("UTF-8"));
    if(ReleaseInfo.compare(r.version,current)>0){available=r;state="available";message="";}
    else{state="latest";message="已是最新版本";}
   }catch(Exception ignored){}
   finally{disconnect();synchronized(this){busy=false;emit(state,message);}}
  },"CheckVersion").start();
 }
 private static Signature[] signatures(PackageInfo info){
  return Build.VERSION.SDK_INT>=28?info.signingInfo.getApkContentsSigners():info.signatures;
 }
 private void verify(File file,ReleaseInfo r)throws Exception{
  if(file.length()!=r.size)throw new IOException("length");
  try(InputStream in=new FileInputStream(file)){
   if(!r.sha.equals(Archive.digest(in,null,r.size)))throw new IOException("digest");
  }
  PackageManager pm=owner.getPackageManager();
  int flags=Build.VERSION.SDK_INT>=28?PackageManager.GET_SIGNING_CERTIFICATES:PackageManager.GET_SIGNATURES;
  PackageInfo local=pm.getPackageInfo(owner.getPackageName(),flags);
  PackageInfo next=pm.getPackageArchiveInfo(file.getPath(),flags);
  if(next==null||!local.packageName.equals(next.packageName)||!r.version.equals(next.versionName)
    ||(Build.VERSION.SDK_INT>=28?next.getLongVersionCode()<=local.getLongVersionCode():next.versionCode<=local.versionCode)
    ||next.applicationInfo.minSdkVersion>Build.VERSION.SDK_INT||signatures(local).length==0
    ||!Arrays.equals(signatures(local),signatures(next)))throw new IOException("incompatible");
 }
 synchronized void download(boolean install){
  if(closed||busy||available==null)return;
  final ReleaseInfo r=available;
  busy=true;cancelled=false;manual=true;
  new Thread(()->{
   File tmp=new File(owner.getCacheDir(),"songmo-update.part");
   String state="error",message="更新包校验失败，请重新检查版本。";
   try{
    if(!install){
     tmp.delete();apk.delete();
     message="存储空间不足，请释放空间后重试。";
     if(tmp.getParentFile().getUsableSpace()<r.size+33554432L)throw new IOException();
     message="下载失败，请检查网络和可用空间后重试。";
     HttpsURLConnection c=open(r.url);
     try(InputStream in=c.getInputStream();FileOutputStream out=new FileOutputStream(tmp)){
      byte[] buf=new byte[65536];long count=0;int last=0,n;
      while(!cancelled&&(n=in.read(buf))!=-1){
       count+=n;if(count>r.size)throw new IOException();
       out.write(buf,0,n);
       int progress=(int)(100*count/r.size);
       if(last!=progress){emit("progress",Integer.toString(progress));last=progress;}
      }
      out.getFD().sync();
     }
     if(cancelled)throw new IOException();
     emit("verifying","正在校验安装包和签名…");
     message="安装包不完整、版本不兼容或签名不符，已停止更新。";
     LedgerStore.atomic(tmp,apk);
    }
    verify(apk,r);state=install?"install":"ready";message="";
   }catch(Exception e){apk.delete();}
   finally{
    tmp.delete();disconnect();
    synchronized(this){
     busy=false;
     if(cancelled){apk.delete();emit("cancelled","已取消下载");}
     else if("install".equals(state))owner.runOnUiThread(()->installVerified());
     else emit(state,message);
    }
   }
  },"DownloadUpdate").start();
 }
 private void installVerified(){
  if(closed||cancelled||owner.isFinishing()||!owner.hasWindowFocus()||owner.gate.locked()){
   emit("ready","");return;
  }
  try{
   if(!owner.getPackageManager().canRequestPackageInstalls()){emit("permission","");return;}
   Uri uri=Uri.parse("content://"+owner.getPackageName()+".files/update/songmo-update.apk");
   Intent i=new Intent(Intent.ACTION_VIEW).setDataAndType(uri,"application/vnd.android.package-archive")
    .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
   owner.startActivityForResult(i,INSTALL);emit("installing","");
  }catch(Exception e){emit("error","无法打开系统安装器，请检查安装权限。");}
 }
 void access(){
  if(closed||owner.gate.locked()||available==null||!apk.exists())return;
  try{
   requesting=true;
   owner.startActivityForResult(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,Uri.parse("package:"+owner.getPackageName())),ACCESS);
  }catch(Exception e){requesting=false;emit("error","请在系统设置中允许松墨账簿安装应用。");}
 }
 void returned(int code){
  if(code==ACCESS&&requesting){requesting=false;emit("ready","");}
  if(code==INSTALL)emit("returned","");
 }
}
