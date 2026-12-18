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
  Set<String> set=new LinkedHashSet<>();JSONArray a=new JSONArray(d);
  for(int j=0;j<a.length();j++){
   JSONArray fs=a.getJSONObject(j).getJSONArray("files");
   for(int k=0;k<fs.length();k++){
    String id=fs.getJSONObject(k).getString("id");
    if(!id.matches("[0-9a-f-]{36}"))throw new IOException();set.add(id);
   }
  }return set;
 }
 static void export(String data,File root,OutputStream dest)throws Exception{
  try(ZipOutputStream z=new ZipOutputStream(new BufferedOutputStream(dest))){
   JSONObject sums=new JSONObject();
   z.putNextEntry(new ZipEntry(DATA));sums.put(DATA,digest(new ByteArrayInputStream(data.getBytes(StandardCharsets.UTF_8)),z,LIMIT));z.closeEntry();
   for(String id:ids(data)){
    z.putNextEntry(new ZipEntry(id));
    try(InputStream i=new FileInputStream(new File(root,id))){sums.put(id,digest(i,z,MAXFILE));}
    z.closeEntry();
   }
   z.putNextEntry(new ZipEntry(INDEX));z.write(sums.toString().getBytes(StandardCharsets.UTF_8));z.closeEntry();
  }
 }
 static class Pending implements Closeable {
  String data;File stage;boolean legacy;Map<String,String> sums=new HashMap<>();
  public void close(){if(stage!=null){File[] files=stage.listFiles();if(files!=null)for(File f:files)f.delete();stage.delete();}}
  void install(File root)throws Exception{
   for(String id:ids(data)){
    File to=new File(root,id),src=new File(stage,id);
    if(to.exists()){
     try(InputStream in=new FileInputStream(to)){if(!sums.get(id).equals(digest(in,null,MAXFILE)))throw new IOException("conflict");}
    }else if(!src.renameTo(to))throw new IOException("move");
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
       else{if(p.data!=null)throw new IOException();p.legacy=name.equals(OLD);p.data=out.toString("UTF-8");p.sums.put(name,hash);}
      }else if(name.matches("[a-f0-9-]{36}")){
       try(OutputStream out=stage?new FileOutputStream(new File(p.stage,name)):null){
        p.sums.put(name,digest(in,out,Math.min(MAXFILE,cache.getUsableSpace()-16777216)));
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
