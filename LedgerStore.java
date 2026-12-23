package cn.weiye.ledger;

import java.io.*;
import java.nio.charset.StandardCharsets;
import java.nio.file.StandardCopyOption;
import java.util.*;
import org.json.*;

// All instances in this single-process app share the lock. Each WebView has its own revision.
final class LedgerStore {
 static final Object LOCK=new Object();
 static final int KEEP=13;
 final File root,live,history;
 private String revision;
 private boolean loaded;
 interface Checkpoint {void reached(String where)throws IOException;}
 Checkpoint hook=where->{};
 LedgerStore(File root){
  this.root=root;live=new File(root,"ledger.json");history=new File(root,"history");
 }
 static final class Fault extends IOException{Fault(String message){super(message);}}
 static void atomic(File from,File to)throws IOException{
  java.nio.file.Files.move(from.toPath(),to.toPath(),StandardCopyOption.ATOMIC_MOVE,StandardCopyOption.REPLACE_EXISTING);
 }
 static String hash(byte[] bytes)throws Exception{
  return Archive.digest(new ByteArrayInputStream(bytes),null,Archive.LIMIT);
 }
 // Verify the entire file without allocating another ledger-sized array.
 static String fileHash(File f)throws Exception{
  try(InputStream in=new FileInputStream(f)){return Archive.digest(in,null,Archive.LIMIT);}
 }
 static byte[] bytes(File f)throws IOException{
  if(!f.isFile()||f.length()>Archive.LIMIT)throw new IOException("ledger size");
  return java.nio.file.Files.readAllBytes(f.toPath());
 }
 static String decode(byte[] bytes)throws Exception{
  String s=StandardCharsets.UTF_8.newDecoder().decode(java.nio.ByteBuffer.wrap(bytes)).toString();
  if(!s.trim().startsWith("[")||!s.trim().endsWith("]"))throw new IOException("format");
  return s;
 }
 static void writeVerified(File f,byte[] b,String sha)throws Exception{
  try(FileOutputStream o=new FileOutputStream(f)){
   o.write(b);o.getFD().sync();
  }
  if(!sha.equals(fileHash(f)))throw new Fault("回读校验失败，请检查手机存储");
 }
 static void directory(File f)throws IOException{
  if(!f.isDirectory()&&!f.mkdir())throw new IOException("mkdir");
 }
 static final String VERSION="[0-9]{13,17}-[0-9]+-[a-f0-9]{64}";
 File[] versions()throws IOException{
  if(!history.exists())return new File[0];
  File[] files=history.listFiles((dir,n)->n.matches(VERSION));
  if(files==null)throw new IOException("history");
  Arrays.sort(files,(a,b)->b.getName().compareTo(a.getName()));
  return files;
 }
 String token()throws Exception{
  if(!live.exists())return "absent";
  try(InputStream in=new FileInputStream(live)){return Archive.digest(in,null,Long.MAX_VALUE);}
 }
 File next(String sha,int count)throws IOException{
  File[] all=versions();
  long previous=all.length==0?0:Long.parseLong(all[0].getName().split("-")[0]);
  return new File(history,Math.max(System.currentTimeMillis(),previous+1)+"-"+count+"-"+sha);
 }
 void snapshot(byte[] raw,String sha,int count)throws Exception{
  directory(history);
  File pending=new File(history,"pending");
  writeVerified(pending,raw,sha);
  atomic(pending,next(sha,count));
 }
 boolean known(String sha)throws Exception{
  File[] all=versions();
  if(all.length==0||!all[0].getName().endsWith("-"+sha))return false;
  File mirror=all[0];
  if(mirror.length()<=Archive.LIMIT&&sha.equals(fileHash(mirror)))return true;
  // Only rebuild a damaged mirror when live matches the last committed digest.
  File repair=new File(history,"repair");
  writeVerified(repair,bytes(live),sha);
  atomic(repair,mirror);
  return true;
 }
 String load()throws Exception{
  synchronized(LOCK){
   loaded=false;revision=null;revision=token();
   if(!live.exists()){
    if(versions().length>0||new File(root,"ledger.json.new").exists()||new File(root,"ledger.json.bak").exists()||new File(root,"exported").exists())
     throw new Fault("主账本缺失");
    loaded=true;return "[]";
   }
   byte[] raw=bytes(live);
   String text=decode(raw);int count=new JSONArray(text).length();
   if(!known(revision)){
    File pending=new File(history,"pending");
    if(pending.isFile()&&revision.equals(fileHash(pending)))atomic(pending,next(revision,count));
    else if(versions().length==0)snapshot(raw,revision,count); // first upgrade
    else throw new Fault("主账本与历史校验值不符");
   }
   loaded=true;
   return text;
  }
 }
 void guard()throws Exception{
  if(revision==null||!revision.equals(token()))throw new Fault("账本已变化，请重新打开应用后核对，未覆盖原数据");
 }
 String read()throws Exception{
  synchronized(LOCK){
   guard();if(!loaded)throw new Fault("请先恢复账本");
   return live.exists()?decode(bytes(live)):"[]";
  }
 }
 void save(String text,boolean recovery)throws Exception{
  synchronized(LOCK){
   if(!loaded&&!recovery)throw new Fault("请先恢复账本");
   guard();
   byte[] raw=text.getBytes(StandardCharsets.UTF_8);
   if(raw.length>Archive.LIMIT)throw new Fault("账本已达 16 MiB 上限，请先导出备份");
   if(!text.equals(decode(raw)))throw new Fault("请检查文字编码");
   JSONArray rows=new JSONArray(text);
   int count=rows.length();
   Set<String> attachments=Archive.ids(rows);
   String sha=hash(raw);
   if(root.getUsableSpace()<raw.length*2L+8*1024*1024)throw new Fault("手机空间不足，请释放空间后重试");
   for(String id:attachments){
    File f=new File(root,id);
    if(!f.isFile()||f.length()>Archive.MAXFILE)throw new Fault("附件缺失或超限，请检查附件或恢复完整 ZIP");
   }
   if(loaded&&live.exists()&&!known(revision))throw new Fault("本机历史校验失败，请先导出备份");
   if(!loaded&&live.exists()){
    // Never overwrite the only copy of a damaged ledger during manual recovery.
    File evidence=new File(root,"damaged-"+UUID.randomUUID());
    try(InputStream in=new FileInputStream(live);FileOutputStream out=new FileOutputStream(evidence)){
     if(!revision.equals(Archive.digest(in,out,Long.MAX_VALUE)))throw new IOException("changed");
     out.getFD().sync();
    }
    try(InputStream in=new FileInputStream(evidence)){
     if(!revision.equals(Archive.digest(in,null,Long.MAX_VALUE)))throw new IOException("copy");
    }
   }
   directory(history);
   File tmp=new File(root,"ledger.stage"),pending=new File(history,"pending");
   File version=next(sha,count);
   try{
    writeVerified(tmp,raw,sha);hook.reached("staged");
    writeVerified(pending,raw,sha);hook.reached("mirrored");
    atomic(tmp,live);hook.reached("published");
    if(!sha.equals(token()))throw new Fault("写入校验失败，请重新打开应用查看历史版本");
    atomic(pending,version);
    revision=sha;loaded=true;
   }finally{tmp.delete();}
   // Only rotate after both files are durable and verified.
   try{
    File[] all=versions();
    for(int i=KEEP;i<all.length;i++)all[i].delete();
   }catch(IOException ignored){}
  }
 }
 String historyList()throws Exception{
  synchronized(LOCK){
   JSONArray out=new JSONArray();
   for(File f:versions()){
    String name=f.getName();String[] a=name.split("-");
    if(loaded&&a[2].equals(revision))continue;
    out.put(new JSONObject().put("id",name).put("time",Long.parseLong(a[0])).put("count",Integer.parseInt(a[1])));
   }
   return out.toString();
  }
 }
 String inspect(String name)throws Exception{
  synchronized(LOCK){
   if(!name.matches(VERSION))throw new IOException("version");
   byte[] b=bytes(new File(history,name));
   if(!name.endsWith("-"+hash(b)))throw new Fault("所选版本已损坏，请选择其他版本");
   String text=decode(b);
   for(String id:Archive.ids(text))Archive.verifyFile(root,id,null);
   return text;
  }
 }
 void exported(String data)throws Exception{
  synchronized(LOCK){
   guard();
   String sha=hash(data.getBytes(StandardCharsets.UTF_8));
   if("absent".equals(revision)&&"[]".equals(data))save(data,false);
   if(!sha.equals(revision))throw new IOException();
   File tmp=new File(root,"export.stage");
   byte[] b=sha.getBytes(StandardCharsets.UTF_8);
   writeVerified(tmp,b,hash(b));atomic(tmp,new File(root,"exported"));
  }
 }
 String status()throws Exception{
  synchronized(LOCK){
   File f=new File(root,"exported");
   return new JSONObject().put("time",f.lastModified()).put("current",f.isFile()&&revision!=null&&revision.equals(decodeMarker(f))).toString();
  }
 }
 private String decodeMarker(File f)throws IOException{return new String(bytes(f),StandardCharsets.UTF_8);}
}
