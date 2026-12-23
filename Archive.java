package cn.weiye.ledger;
import java.io.*;
import java.util.*;
import java.util.zip.*;
import java.nio.charset.StandardCharsets;
import java.security.*;
import org.json.*;

final class Archive {
 static final String DATA="weiye-v2.json", OLD="weiye-v1.json", INDEX="checksums.json";
 static final int LIMIT=16*1024*1024, MAXFILE=100*1024*1024;
 static String digest(InputStream i,OutputStream o,long limit)throws Exception{
  MessageDigest h=MessageDigest.getInstance("SHA-256");
  byte[] b=new byte[65536];int n;
  while((n=i.read(b))!=-1){if((limit-=n)<0)throw new IOException("size");h.update(b,0,n);if(o!=null)o.write(b,0,n);}
  StringBuilder s=new StringBuilder();
  for(byte v:h.digest())s.append(Integer.toHexString(256+(v&255)).substring(1));
  return s.toString();
 }
 static Set<String> ids(String d)throws Exception{
  return ids(new JSONArray(d));
 }
 static Set<String> ids(JSONArray a)throws Exception{
  Set<String> set=new LinkedHashSet<>();
  for(int j=0;j<a.length();j++){
   JSONArray fs=a.getJSONObject(j).getJSONArray("files");
   for(int k=0;k<fs.length();k++){
    String id=fs.getJSONObject(k).getString("id");
    if(!id.matches("[0-9a-f-]{36}"))throw new IOException();set.add(id);
   }
  }return set;
 }
 static void verifyFile(File root,String id,String expected)throws Exception{
  File f=new File(root,id);
  String actual;
  try(InputStream in=new FileInputStream(f)){actual=digest(in,null,MAXFILE);}
  if(expected!=null&&!expected.equals(actual))throw new IOException("attachment conflict");
  remember(root,id,actual);
 }
 static void remember(File root,String id,String sha)throws Exception{
  File dir=new File(root,"attachment-hashes");LedgerStore.directory(dir);
  File stamp=new File(dir,id);
  if(stamp.exists()){
   if(!sha.equals(new String(LedgerStore.bytes(stamp),StandardCharsets.UTF_8)))
    throw new LedgerStore.Fault("附件与原件校验值不符，请保留现有备份");
  }else{
   File tmp=File.createTempFile("sum-",".tmp",dir);
   try{
    byte[] bytes=sha.getBytes(StandardCharsets.UTF_8);
    LedgerStore.writeVerified(tmp,bytes,LedgerStore.hash(bytes));LedgerStore.atomic(tmp,stamp);
   }finally{tmp.delete();}
  }
 }
 static void export(String data,File root,OutputStream dest)throws Exception{
  try(ZipOutputStream z=new ZipOutputStream(new BufferedOutputStream(dest))){
   JSONObject sums=new JSONObject();
   z.putNextEntry(new ZipEntry(DATA));sums.put(DATA,digest(new ByteArrayInputStream(data.getBytes(StandardCharsets.UTF_8)),z,LIMIT));z.closeEntry();
   for(String id:ids(data)){
    z.putNextEntry(new ZipEntry(id));
    try(InputStream i=new FileInputStream(new File(root,id))){String sha=digest(i,z,MAXFILE);remember(root,id,sha);sums.put(id,sha);}
    z.closeEntry();
   }
   z.putNextEntry(new ZipEntry(INDEX));z.write(sums.toString().getBytes(StandardCharsets.UTF_8));z.closeEntry();
  }
 }
 static class Pending implements Closeable {
  String data;File stage;boolean legacy;Map<String,String> sums=new HashMap<>();
  public void close(){if(stage!=null){File[] files=stage.listFiles();if(files!=null)for(File f:files)f.delete();stage.delete();}}
  void install(File root)throws Exception{
   Set<String> all=ids(data),replace=new HashSet<>();
   for(String id:all){
    File to=new File(root,id),src=new File(stage,id);
    File stamp=new File(new File(root,"attachment-hashes"),id);
    String expected=sums.get(id);
    if(stamp.exists()&&!expected.equals(new String(LedgerStore.bytes(stamp),StandardCharsets.UTF_8)))
     throw new LedgerStore.Fault("备份附件与原件校验值冲突，未恢复");
    if(to.exists()){
     try(InputStream in=new FileInputStream(to)){
      if(expected.equals(digest(in,null,Long.MAX_VALUE))){remember(root,id,expected);continue;}
     }
     if(!stamp.isFile())throw new LedgerStore.Fault("同名附件内容不同，无法确认原件，未恢复");
    }
    replace.add(id);
    try(InputStream in=new FileInputStream(src)){
      if(!sums.get(id).equals(digest(in,null,MAXFILE)))throw new IOException("staging");
     }
   }
   for(String id:replace){
    File to=new File(root,id);
    if(to.exists()){
     File bad=new File(root,"damaged-"+UUID.randomUUID());
     java.nio.file.Files.copy(to.toPath(),bad.toPath());
    }
     LedgerStore.atomic(new File(stage,id),to);
     verifyFile(root,id,sums.get(id));
   }
  }
 }
 static Pending check(InputStream input,File cache,boolean stage)throws Exception{
  Pending p=new Pending();File tmp=File.createTempFile("ledger",".zip",cache);
  try{
   try(OutputStream o=new FileOutputStream(tmp)){digest(input,o,cache.getUsableSpace()-32L*1024*1024);}
   if(stage){p.stage=new File(cache,UUID.randomUUID().toString());if(!p.stage.mkdir())throw new IOException();}
   try(ZipFile zip=new ZipFile(tmp)){
    Set<String> names=new HashSet<>();JSONObject idx=null;
    Enumeration<? extends ZipEntry> entries=zip.entries();
    while(entries.hasMoreElements()){
     ZipEntry e=entries.nextElement();String name=e.getName();
     if(!names.add(name))throw new IOException("duplicate");
     CRC32 crc=new CRC32();
     try(InputStream in=new CheckedInputStream(zip.getInputStream(e),crc)){
      if(name.equals(OLD)||name.equals(DATA)||name.equals(INDEX)){
       ByteArrayOutputStream out=new ByteArrayOutputStream();
       String hash=digest(in,out,LIMIT);
       if(name.equals(INDEX))idx=new JSONObject(out.toString("UTF-8"));
       else{if(p.data!=null)throw new IOException();p.legacy=name.equals(OLD);p.data=LedgerStore.decode(out.toByteArray());p.sums.put(name,hash);}
      }else if(name.matches("[a-f0-9-]{36}")){
       try(FileOutputStream out=stage?new FileOutputStream(new File(p.stage,name)):null){
        p.sums.put(name,digest(in,out,Math.min(MAXFILE,cache.getUsableSpace()-16777216)));if(out!=null)out.getFD().sync();
       }
      }else throw new IOException("unexpected file");
      if(crc.getValue()!=e.getCrc())throw new IOException("crc");
     }
    }
    if(p.data==null)throw new IOException("missing data");
    Set<String> expected=ids(p.data);expected.add(p.legacy?OLD:DATA);
    if(!expected.equals(p.sums.keySet()))throw new IOException("incomplete");
    if(!p.legacy){
     if(idx==null||idx.length()!=expected.size())throw new IOException("manifest");
     for(String id:expected)if(!p.sums.get(id).equals(idx.getString(id)))throw new IOException("checksum");
    }else if(idx!=null)throw new IOException();
   }
   return p;
  }catch(Exception e){p.close();throw e;}finally{tmp.delete();}
 }
}
