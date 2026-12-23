package cn.weiye.ledger;
import android.app.*;
import android.os.Bundle;
import android.content.*;
import android.net.Uri;
import android.database.Cursor;
import android.webkit.*;
import android.widget.Toast;
import android.provider.*;
import android.util.AtomicFile;
import org.json.*;
import java.io.*;
import java.util.*;
import java.util.zip.*;
import java.nio.charset.StandardCharsets;
import java.text.SimpleDateFormat;
public class Main extends Activity {
 final VoiceInput voice=new VoiceInput(this);
 protected void onResume(){super.onResume();voice.resume();}
 protected void onPause(){voice.pause();super.onPause();}
 public void onRequestPermissionsResult(int request,String[] names,int[] grants){
  super.onRequestPermissionsResult(request,names,grants);
  if(request==VoiceInput.REQUEST)voice.permission(grants);
 }
 ScreenGate gate;AgentConfig agent;
 volatile boolean trial;volatile Uri encryptedInput;
 private char[] exportPassword;
 synchronized char[] takePassword(){char[] a=exportPassword;exportPassword=null;return a;}
 void erase(char[] a){if(a!=null)Arrays.fill(a,(char)0);}
 protected void onStop(){voice.background();if(gate!=null)gate.stop();super.onStop();}
 Updater updates;
 protected void onDestroy(){
  updates.close();
  erase(takePassword());if(gate!=null)gate.destroy();
  if(pending!=null)pending.close();
  ready=false;incoming=null;
  if(w!=null){
   w.stopLoading();
   w.removeJavascriptInterface("Phone");
   w.setWebChromeClient(null);w.setWebViewClient(null);
   if(w.getParent() instanceof android.view.ViewGroup)
    ((android.view.ViewGroup)w.getParent()).removeView(w);
   w.destroy();w=null;
  }
  super.onDestroy();
 }
 WebView w; LedgerStore db; volatile String issue=""; volatile Archive.Pending pending;
 final static int LIMIT=16*1024*1024;
 // Only reclaim app-generated temporary backup files on the first launch in a process.
 private static boolean swept;
 private void cleanBackupCache(){
  if(swept)return;
  swept=true;
  File[] files=getCacheDir().listFiles();
  if(files==null)return;
  for(File f:files){
   if(f.isFile()&&f.getName().matches("((ledger|export-|opened-)[0-9-]+[.]zip|sealed-[0-9-]+[.]smbak)"))f.delete();
   if(f.isDirectory()&&f.getName().matches("[a-f0-9-]{36}")){
    File[] items=f.listFiles();
    if(items!=null)for(File part:items)if(part.isFile()&&part.getName().matches("[a-f0-9-]{36}"))part.delete();
    f.delete();
   }
  }
 }
 public void onCreate(Bundle b){
  super.onCreate(b);updates=new Updater(this);cleanBackupCache();db=new LedgerStore(getFilesDir());
  // Complete an interrupted write made by older Android AtomicFile versions.
  if(new File(getFilesDir(),"ledger.json.bak").exists()&&!db.history.exists()){
   try(InputStream ignored=new AtomicFile(db.live).openRead()){}catch(IOException ignored){}
  }
  w=new WebView(this);
  // Avoid stale WebView tiles on the Android emulator's virtual GPU.
  if(android.os.Build.HARDWARE.startsWith("ranchu")||android.os.Build.MODEL.startsWith("sdk_gphone")||android.os.Build.PRODUCT.startsWith("sdk_"))w.setLayerType(android.view.View.LAYER_TYPE_SOFTWARE,null);
  setContentView(w);gate=new ScreenGate(this);agent=new AgentConfig(getPreferences(0));WebSettings s=w.getSettings();
  s.setJavaScriptEnabled(true);s.setAllowContentAccess(false);s.setAllowFileAccess(false);s.setBlockNetworkLoads(true);
  w.setWebChromeClient(new WebChromeClient());w.setWebViewClient(new WebViewClient(){
    public void onPageFinished(WebView v,String url){ready=true;if(incoming!=null)offerIncoming();}
    public boolean shouldOverrideUrlLoading(WebView v,WebResourceRequest r){return true;}
  });
  if(b==null)receive(getIntent());w.addJavascriptInterface(new Bridge(),"Phone");w.loadUrl("file:///android_asset/index.html");
 }
 public void onBackPressed(){if(gate.locked()){moveTaskToBack(true);return;}w.evaluateJavascript("goBack()",r->{if(!isDestroyed()&&!"true".equals(r))moveTaskToBack(true);});}
 void toast(String m){js("msg("+JSONObject.quote(m)+")");}
 void js(String code){runOnUiThread(()->{if(w!=null&&!isDestroyed())w.evaluateJavascript(code,null);});}
 void launch(Intent i,int n){runOnUiThread(()->{try{startActivityForResult(i,n);}catch(Exception e){if(n==12)erase(takePassword());if(n==4)js("smartError('文件选择服务不可用')");else{js("busy(false)");toast("没有找到可使用的应用");}}});}
 void problem(Exception e){
  issue=e instanceof LedgerStore.Fault?e.getMessage():"操作未完成，请检查存储空间和文件完整性";
 }
 void storeAttachment(Uri uri,String id)throws Exception{
  try(InputStream i=getContentResolver().openInputStream(uri);FileOutputStream o=openFileOutput(id,0)){
   String sha=Archive.digest(i,o,Archive.MAXFILE);o.getFD().sync();
   Archive.verifyFile(getFilesDir(),id,sha);
  }catch(Exception e){deleteFile(id);throw e;}
 }
 final Set<String> staged=Collections.synchronizedSet(new HashSet<>());
 boolean ready;
 Intent incoming;
 protected void onNewIntent(Intent i){super.onNewIntent(i);receive(i);}
 void offerIncoming(){
  boolean file=true;
  try{
   file=Intent.ACTION_VIEW.equals(incoming.getAction())||incoming.hasExtra(Intent.EXTRA_STREAM)||
    (incoming.getClipData()!=null&&incoming.getClipData().getItemCount()>0&&incoming.getClipData().getItemAt(0).getUri()!=null);
  }catch(RuntimeException bad){incoming=null;toast("无法读取分享内容");return;}
  js("offerImport("+file+")");
 }
 void receive(Intent i){
  if(i==null||(!Intent.ACTION_SEND.equals(i.getAction())&&!Intent.ACTION_VIEW.equals(i.getAction())))return;
  if(incoming!=null){toast("请先处理上一份文件");return;}
  incoming=i;setIntent(new Intent());if(ready)offerIncoming();
 }
 static String clip(String t){return t.length()>24000?t.substring(0,23980)+"\n[文字已截断]":t;}
 private volatile String scanId="";
 private static boolean visual(String name,String type){
  return type.startsWith("image/")||type.equals("application/pdf")||name.toLowerCase(Locale.ROOT).matches(".*[.](pdf|png|jpg|jpeg|webp|heic|heif|bmp)");
 }
 private File scanFile(String id)throws IOException{
  if(!id.equals(scanId)||!staged.contains(id)||!id.matches("[a-f0-9-]{36}"))throw new IOException();
  return getFileStreamPath(id);
 }
 void importItem(Intent i){importItem(i,false);}
 void importItem(Intent i,boolean attach){
  try{
   Uri u=Intent.ACTION_VIEW.equals(i.getAction())?i.getData():i.getParcelableExtra(Intent.EXTRA_STREAM);
   if(u==null&&i.getClipData()!=null&&i.getClipData().getItemCount()>0)u=i.getClipData().getItemAt(0).getUri();
   if(u==null){
    if(attach){js("attachmentReady(null)");return;}
    CharSequence text=i.getCharSequenceExtra(Intent.EXTRA_TEXT);
    if(text==null)throw new IOException();
    js("smartResult(null,"+JSONObject.quote(clip(text.toString()))+")");return;
   }
   if(!"content".equals(u.getScheme())||u.getAuthority()==null||u.getAuthority().contains(getPackageName()))throw new IOException();
   ContentResolver cr=getContentResolver();
   String name="附件",type=cr.getType(u),id=UUID.randomUUID().toString();
   if(type==null)type="application/octet-stream";
   try(Cursor c=cr.query(u,new String[]{OpenableColumns.DISPLAY_NAME},null,null,null)){
    if(c!=null&&c.moveToFirst()&&c.getString(0)!=null)name=c.getString(0);
   }catch(Exception ignored){}
   name=name.substring(0,Math.min(180,name.length())).replaceAll("[\\p{Cntrl}/\\\\]","_");
   storeAttachment(u,id);
   staged.add(id);
   JSONObject f=new JSONObject().put("name",name).put("type",type).put("id",id);
   if(attach){js("attachmentReady("+f+")");return;}
   scanId=id;
   if(visual(name,type)&&!agent.vision().isEmpty()){
    js("smartResult("+f+",'',true)");return;
   }
   String text="";
   try(Reader r=new Reader(Main.this)){text=r.extract(getFileStreamPath(id),name,type);}catch(Exception|LinkageError ignored){}
   js("smartResult("+f+","+JSONObject.quote(clip(text))+")");
  }catch(Exception e){if(attach)js("attachmentReady(null)");else js("smartError('无法读取，请在原应用下载完成后重新分享，单个文件上限 100 MB')");}
 }
 private List<String> pageImages(String id,boolean pdf)throws Exception{
  List<String> images=new ArrayList<>();
  try(Reader reader=new Reader(Main.this)){
   reader.extract(scanFile(id),pdf?"page.pdf":"image.jpg",pdf?"application/pdf":"image/jpeg",bitmap->{
    ByteArrayOutputStream bytes=new ByteArrayOutputStream();
    if(!bitmap.compress(android.graphics.Bitmap.CompressFormat.JPEG,85,bytes)||bytes.size()>2500000)throw new IOException();
    images.add(android.util.Base64.encodeToString(bytes.toByteArray(),android.util.Base64.NO_WRAP));
   });
  }
  if(images.isEmpty())throw new IOException();
  return images;
 }
 void infer(String endpoint,String key,String model,String rules,String input,int request,String fileId,boolean pdf){
  javax.net.ssl.HttpsURLConnection c=null;
  int status=0;
  try{
   boolean image=!fileId.isEmpty();
   if(key==null)key=agent.secret(endpoint,model,image);
   java.net.URL url=new java.net.URL(endpoint);
   if(!"https".equals(url.getProtocol())||url.getUserInfo()!=null||url.getHost().isEmpty())throw new IOException();
   byte[] body=ModelIO.request(endpoint,model,rules,clip(input),image?pageImages(fileId,pdf):Collections.emptyList()).toString().getBytes(StandardCharsets.UTF_8);
   if(isDestroyed())return;
   c=(javax.net.ssl.HttpsURLConnection)url.openConnection();
   c.setInstanceFollowRedirects(false);c.setConnectTimeout(10000);c.setReadTimeout(image?90000:45000);
   c.setRequestMethod("POST");c.setDoOutput(true);c.setUseCaches(false);
   c.setRequestProperty("Content-Type","application/json");c.setRequestProperty("Authorization","Bearer "+key);
   c.setFixedLengthStreamingMode(body.length);
   try(OutputStream o=c.getOutputStream()){o.write(body);}
   status=c.getResponseCode();if(status!=200)throw new IOException();
   try(InputStream in=c.getInputStream();ByteArrayOutputStream out=new ByteArrayOutputStream()){
    copy(in,out,1000000);
    String answer=ModelIO.answer(endpoint,out.toString("UTF-8"));
    js((request>0?"agentReply("+request+",":"smartAnswer(")+JSONObject.quote(clip(answer))+")");
   }
  }catch(Exception|LinkageError e){
   if(request>0)js("agentReply("+request+",null)");
   else{
    String why=status==401||status==403?"请核对密钥和模型权限":status==429?"接口限流或额度不足":status==413?"图片过大":status==400||status==404?"请核对接口、模型名称和图片支持":status==200?"模型没有返回完整内容":"请检查文件、网络和接口";
    js("smartError("+JSONObject.quote("AI 识别失败，"+why+"。可重试或改用本机提取。")+")");
   }
  }finally{if(c!=null)c.disconnect();}
 }
 class Bridge {
  @JavascriptInterface public String appVersion(){return updates.version();}
  @JavascriptInterface public void checkUpdate(boolean user){updates.check(user);}
  @JavascriptInterface public void downloadUpdate(){updates.download(false);}
  @JavascriptInterface public void installUpdate(){updates.download(true);}
  @JavascriptInterface public void cancelUpdate(){updates.cancel();}
  @JavascriptInterface public void allowUpdate(){runOnUiThread(()->updates.access());}
  @JavascriptInterface public String agentInfo(){return agent.info();}
  @JavascriptInterface public boolean configure(String url,String model,String key,String vision){return agent.set(url,model,key,vision);}
  @JavascriptInterface public void plan(String url,String model,String rules,String question,int id){
   if(id>0)new Thread(()->infer(url,null,model,rules,question,id,"",false)).start();
  }
  @JavascriptInterface public boolean lockedMode(){return gate.enabled();}
  @JavascriptInterface public void changeLock(){runOnUiThread(()->gate.prompt(true));}
  @JavascriptInterface public String hashes(String ids){
   JSONObject out=new JSONObject();
   try{
    JSONArray keys=new JSONArray(ids);
    for(int i=0;i<keys.length();i++){
     String id=keys.getString(i);
     if(!id.matches("[a-f0-9-]{36}")||out.has(id))continue;
     File stamp=new File(new File(getFilesDir(),"attachment-hashes"),id);
     if(stamp.isFile()&&stamp.length()==64)out.put(id,new String(LedgerStore.bytes(stamp),StandardCharsets.UTF_8));
    }
   }catch(Exception ignored){}
   return out.toString();
  }
  @JavascriptInterface public void secureExport(String password){
   synchronized(Main.this){erase(takePassword());exportPassword=password.toCharArray();}
   Intent create=new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("application/octet-stream")
    .putExtra(Intent.EXTRA_TITLE,"SongmoLedger-"+new SimpleDateFormat("yyyyMMdd-HHmmss",Locale.US).format(new Date())+".smbak");
   launch(create,12);
  }
  @JavascriptInterface public void unlockBackup(String password){
   Uri uri=encryptedInput;encryptedInput=null;
   if(uri==null){js("busy(false)");return;}
   char[] secret=password.toCharArray();
   new Thread(()->{try{restore(uri,secret);}
    catch(Exception bad){toast("未读取，请检查密码、备份完整性和剩余空间");}
    finally{erase(secret);js("busy(false)");}
   }).start();
  }
  @JavascriptInterface public void cancelUnlock(){encryptedInput=null;}
  @JavascriptInterface public void trialFile(String id,String name,String type){
   Archive.Pending p=pending;
   if(!trial||p==null||!id.matches("[a-f0-9-]{36}")||!p.sums.containsKey(id))return;
   showFile("trial/"+p.stage.getName()+"/"+id,name,type);
  }
  @JavascriptInterface public void tryBackup(){
   launch(new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*"),13);
  }
  @JavascriptInterface public boolean compact(){return getPreferences(MODE_PRIVATE).getBoolean("compact",false);}
  @JavascriptInterface public void setCompact(boolean value){getPreferences(MODE_PRIVATE).edit().putBoolean("compact",value).apply();}
  @JavascriptInterface public void discard(String id){
   if(staged.remove(id))try{if(!db.read().contains(id))deleteFile(id);}catch(Exception ignored){}
  }
  @JavascriptInterface public void attachShare(){runOnUiThread(()->{
   Intent i=incoming;incoming=null;if(i!=null)new Thread(()->importItem(i,true)).start();
   else js("attachmentReady(null)");
  });}
  @JavascriptInterface public void wechat(){runOnUiThread(()->{
   try{
    Intent i=getPackageManager().getLaunchIntentForPackage("com.tencent.mm");
    if(i==null)throw new ActivityNotFoundException();
    startActivity(i);
   }catch(Exception e){js("wechatMissing()");}
  });}
  @JavascriptInterface public void listen(int id){runOnUiThread(()->voice.start(id));}
  @JavascriptInterface public void finishVoice(int id){runOnUiThread(()->voice.finish(id));}
  @JavascriptInterface public void cancelVoice(int id){runOnUiThread(()->voice.cancel(id,""));}
  @JavascriptInterface public void micSettings(){
   launch(new Intent(android.provider.Settings.ACTION_APPLICATION_DETAILS_SETTINGS,Uri.parse("package:"+getPackageName())),9);
  }
  @JavascriptInterface public void acceptShare(boolean yes){runOnUiThread(()->{
   Intent i=incoming;incoming=null;if(yes&&i!=null)new Thread(()->importItem(i)).start();
  });}
  @JavascriptInterface public void extract(String url,String key,String model,String schema,String text){
   new Thread(()->infer(url,key,model,schema,text,0,"",false)).start();
  }
  @JavascriptInterface public void extractSaved(String url,String model,String rules,String text,String id,boolean pdf){
   new Thread(()->infer(url,null,model,rules,text,0,id,pdf)).start();
  }
  @JavascriptInterface public void scanLocal(String id,String name,String type){
   new Thread(()->{
    try(Reader r=new Reader(Main.this)){
     String value=r.extract(scanFile(id),name,type);
     js("localScanReady("+JSONObject.quote(id)+","+JSONObject.quote(clip(value))+")");
    }catch(Exception|LinkageError e){js("smartError('本机未能读取单据，可重新选择文件或手动填写。')");}
   }).start();
  }

  @JavascriptInterface public String load(){try{return db.load();}catch(Exception e){problem(e);return "null";}}
  @JavascriptInterface public boolean save(String data){try{db.save(data,false);return true;}catch(Exception e){problem(e);return false;}}
  @JavascriptInterface public String errorMessage(){return issue;}
  @JavascriptInterface public String versions(){try{return db.historyList();}catch(Exception e){return "null";}}
  @JavascriptInterface public String backupStatus(){try{return db.status();}catch(Exception e){return "{}";}}
  @JavascriptInterface public String inspect(String id){try{return db.inspect(id);}catch(Exception e){problem(e);return "null";}}
  @JavascriptInterface public boolean rollback(String id){
   try{String s=db.inspect(id);db.save(s,true);return true;}catch(Exception e){problem(e);return false;}
  }
  @JavascriptInterface public void pick(int n){
   if(n<1||n>6)return;
   if(n==5||n==6){
    final int code=n==5?4:1;
    runOnUiThread(()->{
     try{
      Intent photo=new Intent(android.os.Build.VERSION.SDK_INT>=33?"android.provider.action.PICK_IMAGES":Intent.ACTION_PICK).setType("image/*");
      startActivityForResult(photo,code);
     }catch(ActivityNotFoundException e){
      launch(new Intent(Intent.ACTION_GET_CONTENT).addCategory(Intent.CATEGORY_OPENABLE).setType("image/*"),code);
     }
    });
    return;
   }
   Intent i=new Intent(n==2?Intent.ACTION_CREATE_DOCUMENT:Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType(n==2?"application/zip":"*/*");
   if(n==2)i.putExtra(Intent.EXTRA_TITLE,"SongmoLedger-"+new SimpleDateFormat("yyyyMMdd-HHmmss",Locale.US).format(new Date())+".zip");
   launch(i,n);
  }
  @JavascriptInterface public void view(String id,String name,String type){
   if(!id.matches("[a-f0-9-]{36}"))return;
   showFile(id,name,type);
  }
  private void showFile(String id,String name,String type){
   Uri u=Uri.parse("content://cn.weiye.ledger.files/"+id).buildUpon().appendQueryParameter("name",name.replaceAll("[^a-zA-Z0-9一-龥._ -]","_")).appendQueryParameter("type",type).build();
   launch(new Intent(Intent.ACTION_VIEW).setDataAndType(u,type).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION),9);
  }
  @JavascriptInterface public void remind(String title,String day){
   try{long t=new SimpleDateFormat("yyyy-MM-dd HH:mm",Locale.US).parse(day+" 09:00").getTime();
    launch(new Intent(Intent.ACTION_INSERT).setData(CalendarContract.Events.CONTENT_URI).putExtra(CalendarContract.Events.TITLE,title).putExtra(CalendarContract.EXTRA_EVENT_BEGIN_TIME,t).putExtra(CalendarContract.EXTRA_EVENT_END_TIME,t+1800000L),9);
   }catch(Exception e){toast("日期格式错误");}
  }
  @JavascriptInterface public String restored(){return pending==null?null:pending.data;}
  @JavascriptInterface public boolean finishRestore(boolean ok){
   Archive.Pending p=pending;pending=null;if(p==null)return false;
   try{if(ok&&trial)return false;if(ok){synchronized(LedgerStore.LOCK){db.guard();p.install(getFilesDir());db.save(p.data,true);}}return true;}catch(Exception e){problem(e);return false;}finally{p.close();}}
  @JavascriptInterface public String license(){try(InputStream i=getAssets().open("LICENSE.txt")){ByteArrayOutputStream o=new ByteArrayOutputStream();copy(i,o,LIMIT);return o.toString("UTF-8");}catch(Exception e){return "";}}
 }
 static long copy(InputStream i,OutputStream o,long limit)throws IOException{
  byte[] b=new byte[65536];long total=0;int n;
  while((n=i.read(b))!=-1){total+=n;if(total>limit)throw new IOException("size");o.write(b,0,n);}return total;
 }
 void exportZip(Uri uri,char[] pass)throws Exception{
  String data=db.read();
  String sent;
  File sealed=null;
  File temp=File.createTempFile("export-",".zip",getCacheDir());
  try{
   Archive.export(data,getFilesDir(),new FileOutputStream(temp));
   try(InputStream in=new FileInputStream(temp);Archive.Pending check=Archive.check(in,getCacheDir(),false)){
    if(!data.equals(check.data))throw new IOException();
   }
   if(pass!=null){
    sealed=File.createTempFile("sealed-",".smbak",getCacheDir());
    try(InputStream in=new FileInputStream(temp);FileOutputStream out=new FileOutputStream(sealed)){
     Vault.encrypt(in,out,pass);out.getFD().sync();
    }
    java.security.MessageDigest digest=java.security.MessageDigest.getInstance("SHA-256");
    try(InputStream in=new FileInputStream(sealed)){
     Vault.decrypt(in,new OutputStream(){
      public void write(int b){digest.update((byte)b);}
      public void write(byte[] b,int start,int n){digest.update(b,start,n);}
     },pass,temp.length());
    }
    byte[] original=digest.digest();
    try(InputStream in=new java.security.DigestInputStream(new FileInputStream(temp),digest)){
     byte[] buf=new byte[65536];while(in.read(buf)!=-1){}
    }
    if(!Arrays.equals(original,digest.digest()))throw new IOException("verification");
   }
   File source=sealed==null?temp:sealed;
   // Never truncate a previous backup if a provider returns an existing document.
   try(android.os.ParcelFileDescriptor fd=getContentResolver().openFileDescriptor(uri,"r")){
    if(fd==null||fd.getStatSize()!=0)throw new LedgerStore.Fault("请新建备份文件，避免覆盖已有备份");
   }
   try(InputStream in=new FileInputStream(source);OutputStream out=getContentResolver().openOutputStream(uri,"wt")){
    sent=Archive.digest(in,out,source.length());
   }
  }finally{temp.delete();if(sealed!=null)sealed.delete();}
  try(InputStream in=getContentResolver().openInputStream(uri)){
   if(!sent.equals(Archive.digest(in,null,Long.MAX_VALUE)))throw new IOException("readback");
   db.exported(data);js("refreshBackupStatus()");
  }
 }
 void restore(Uri uri,char[] pass)throws Exception{
  File temp=null;
  try(BufferedInputStream in=new BufferedInputStream(getContentResolver().openInputStream(uri))){
   in.mark(4);int magic=new DataInputStream(in).readInt();in.reset();
   if(magic==Vault.MAGIC&&pass==null){encryptedInput=uri;js("passwordPanel(false)");return;}
   Archive.Pending checked;
   if(pass!=null){
    temp=File.createTempFile("opened-",".zip",getCacheDir());
    try(OutputStream out=new BufferedOutputStream(new FileOutputStream(temp))){
     Vault.decrypt(in,out,pass,getCacheDir().getUsableSpace()-33554432);
    }
    try(InputStream plain=new FileInputStream(temp)){checked=Archive.check(plain,getCacheDir(),true);}
   }else checked=Archive.check(in,getCacheDir(),true);
   if(pending!=null)pending.close();pending=checked;
   if(isDestroyed()){checked.close();return;}
   js(trial?"trialReady()":"restoreReady()");
  }finally{if(temp!=null)temp.delete();}
 }
 protected void onActivityResult(int n,int result,Intent intent){
  super.onActivityResult(n,result,intent);
  if(n==Updater.ACCESS||n==Updater.INSTALL){updates.returned(n);return;}
  if(n==41){gate.finish(result==RESULT_OK);return;}if(n==9)return;
  if(n==4){
   if(result==RESULT_OK&&intent!=null)new Thread(()->importItem(new Intent(Intent.ACTION_VIEW,intent.getData()))).start();
   else js("smartError('已取消选择')");
   return;
  }
  char[] pass=n==12?takePassword():null;
  if(result!=RESULT_OK||intent==null||intent.getData()==null){erase(pass);js("busy(false)");return;}
  Uri u=intent.getData();
  new Thread(()->{try{
    if(n==2||n==12){if(n==12&&pass==null)throw new IOException();exportZip(u,pass);toast("备份完成，已检查账本和附件");}
    if(n==3||n==13){trial=n==13;restore(u,null);}
    if(n==1){
     ContentResolver cr=getContentResolver();String name="附件", type=cr.getType(u),id=UUID.randomUUID().toString();
     try(Cursor c=cr.query(u,new String[]{OpenableColumns.DISPLAY_NAME},null,null,null)){if(c!=null&&c.moveToFirst()&&c.getString(0)!=null)name=c.getString(0);}
     storeAttachment(u,id);
     JSONObject f=new JSONObject().put("name",name).put("id",id).put("type",type==null?"application/octet-stream":type);
     js("addFile("+f.toString()+")");
    }
   }catch(Exception e){toast(e instanceof LedgerStore.Fault?e.getMessage():(n==3||n==13)?"未读取，请检查备份完整性和剩余空间":"操作或校验失败，请检查文件和剩余空间");}finally{erase(pass);js("busy(false)");}
  }).start();
 }
}
