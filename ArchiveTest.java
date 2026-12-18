package cn.weiye.ledger;
import java.io.*;
import java.util.*;
import java.util.zip.*;
import java.nio.file.*;
import org.json.*;
public class ArchiveTest {
 static void check(boolean ok){if(!ok)throw new AssertionError();}
 static byte[] export(String json,File f)throws Exception{
  ByteArrayOutputStream b=new ByteArrayOutputStream();Archive.export(json,f,b);return b.toByteArray();
 }
 static byte[] pack(Map<String,byte[]> map)throws Exception{
  ByteArrayOutputStream b=new ByteArrayOutputStream();try(ZipOutputStream z=new ZipOutputStream(b)){
   for(String k:map.keySet()){z.putNextEntry(new ZipEntry(k));z.write(map.get(k));z.closeEntry();}
  }return b.toByteArray();
 }
 static void bad(byte[] bytes,File cache)throws Exception{
  try(Archive.Pending p=Archive.check(new ByteArrayInputStream(bytes),cache,true)){throw new AssertionError("bad archive accepted");}
  catch(IOException ok){}
 }
 public static void main(String[] args)throws Exception{
  File root=Files.createTempDirectory("archive-test").toFile();
  File target=new File(root,"restore");target.mkdir();File cache=new File(root,"cache");cache.mkdir();
  String id=UUID.randomUUID().toString(),empty=UUID.randomUUID().toString();
  byte[] content=new byte[524331];new Random().nextBytes(content);
  Files.write(new File(root,id).toPath(),content);Files.write(new File(root,empty).toPath(),new byte[0]);
  JSONArray a=new JSONArray();
  for(int t:new int[]{4,1,5,3,2}){
   JSONArray fs=new JSONArray();
   for(String key:new String[]{id,empty})fs.put(new JSONObject().put("name","合同 原件 甲.pdf").put("type","application/pdf").put("id",key));
   a.put(new JSONObject().put("t",t).put("files",fs).put("note","甲\n乙🌱").put("amount",99999));
  }
  String data=a.toString();byte[] zip=export(data,root);
  try(Archive.Pending p=Archive.check(new ByteArrayInputStream(zip),cache,true)){check(data.equals(p.data));p.install(target);p.install(target);}
  check(Arrays.equals(content,Files.readAllBytes(new File(target,id).toPath())));check(new File(target,empty).isFile());check(target.list().length==2);
  bad(Arrays.copyOf(zip,zip.length-8),cache);
  Map<String,byte[]> m=new HashMap<>();try(ZipInputStream z=new ZipInputStream(new ByteArrayInputStream(zip))){ZipEntry e;while((e=z.getNextEntry())!=null)m.put(e.getName(),z.readAllBytes());}
  m.put(id,new byte[]{1});bad(pack(m),cache);m.put(id,content);m.remove(empty);bad(pack(m),cache);
  m.put(empty,new byte[0]);m.remove(Archive.INDEX);bad(pack(m),cache);
  m.put(Archive.OLD,m.remove(Archive.DATA));try(Archive.Pending p=Archive.check(new ByteArrayInputStream(pack(m)),cache,true)){check(p.legacy&&data.equals(p.data));}
  m.put("../x",content);bad(pack(m),cache);check(cache.list().length==0);
  System.out.println("PASS ZIP: unchanged JSON, attachment bytes, IDs, duplicate references, empty files, v1, corrupt/truncated/missing/unsafe content rejected");
  for(File f:target.listFiles())f.delete();target.delete();cache.delete();for(File f:root.listFiles())f.delete();root.delete();
 }
}
