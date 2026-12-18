package cn.weiye.ledger;
import java.io.*;
import java.nio.file.Files;
import java.nio.charset.StandardCharsets;
import java.util.*;
import org.json.*;

public class LedgerStoreTest {
 static void check(boolean b){if(!b)throw new AssertionError();}
 interface Op {void run() throws Exception;}
 static void refused(Op op)throws Exception{try{op.run();throw new AssertionError("unexpected success");}catch(IOException ok){}}
 static String row(int i){return "[{\"id\":\"company01\",\"t\":4,\"role\":\"客户\",\"files\":[],\"name\":\"🧪 企业"+i+"\"}]";}
 static void wipe(File f){if(f.isDirectory())for(File c:f.listFiles())wipe(c);f.delete();}
 public static void main(String[] args)throws Exception{
  File root=Files.createTempDirectory("songmo-stress").toFile();
  try{
   LedgerStore store=new LedgerStore(root);
   check(store.load().equals("[]"));
   File fresh=new File(root,"fresh");check(fresh.mkdir());
   LedgerStore empty=new LedgerStore(fresh);empty.exported(empty.load());
   check(new LedgerStore(fresh).load().equals("[]"));
   // Interrupt before replacement, including an incomplete first save.
   store.hook=step->{if(step.equals("mirrored"))throw new IOException("interrupted");};
   refused(()->store.save(row(1),false));
   check(new LedgerStore(root).load().equals("[]"));
   Files.write(store.live.toPath(),row(0).getBytes(StandardCharsets.UTF_8));
   check(store.load().equals(row(0)));
   LedgerStore stale=new LedgerStore(root);stale.load();
   String last=row(0);
   Random random=new Random(318);
   int faults=0;
   for(int i=1;i<=500;i++){
    final String failAt=new String[]{"staged","mirrored","published","none","none"}[random.nextInt(5)];
    store.hook=where->{if(where.equals(failAt))throw new IOException("injected failure");};
    try{store.save(row(i),false);check(failAt.equals("none"));}
    catch(IOException injected){check(injected.getMessage().equals("injected failure"));faults++;}
    if(failAt.equals("published")||failAt.equals("none"))last=row(i);
    store.hook=where->{};
    check(store.load().equals(last));
   }
   refused(()->stale.save("[]",false));
   check(store.read().equals(last));
   for(int i=501;i<=520;i++)store.save(row(i),false);
   check(store.versions().length==LedgerStore.KEEP);
   JSONArray history=new JSONArray(store.historyList());
   check(history.length()==12);
   String id=history.getJSONObject(0).getString("id");
   check(store.inspect(id).equals(row(519)));
   store.exported(store.read());check(new JSONObject(store.status()).getBoolean("current"));
   store.save(store.inspect(id),true);check(!new JSONObject(store.status()).getBoolean("current"));
   check(new LedgerStore(root).load().equals(row(519)));
   refused(()->store.inspect("../ledger.json"));
   String lastGood=store.versions()[0].getName();
   Files.write(store.versions()[0].toPath(),new byte[]{1});
   check(store.load().equals(row(519)));check(store.inspect(lastGood).equals(row(519)));
   for(String bad:new String[]{row(520),"[]","[","{}",row(99)}){
    Files.write(store.live.toPath(),bad.getBytes(StandardCharsets.UTF_8));
    refused(store::load);refused(()->store.save(row(5),false));
    store.save(store.inspect(lastGood),true);check(store.load().equals(row(519)));
   }
   Files.delete(store.live.toPath());refused(store::load);
   store.save(store.inspect(lastGood),true);check(store.load().equals(row(519)));
   String fileId=UUID.randomUUID().toString();
   File file=new File(root,fileId);
   String data=row(42).replace("\"files\":[]","\"files\":[{\"id\":\""+fileId+"\",\"type\":\"text/plain\",\"name\":\"样本\"}]");
   refused(()->store.save(data,false));
   byte[] original=new byte[131072];random.nextBytes(original);Files.write(file.toPath(),original);
   store.save(data,false);
   ByteArrayOutputStream out=new ByteArrayOutputStream();Archive.export(data,root,out);
   String fileVersion=store.versions()[0].getName();
   Files.write(file.toPath(),new byte[]{1,2});
   refused(()->store.inspect(fileVersion));
   refused(()->Archive.export(data,root,new ByteArrayOutputStream()));
   try(Archive.Pending p=Archive.check(new ByteArrayInputStream(out.toByteArray()),root,true)){
    File unknown=new File(root,"unknown");check(unknown.mkdir());
    Files.write(new File(unknown,fileId).toPath(),new byte[]{9});
    refused(()->p.install(unknown));
    p.install(root);check(Arrays.equals(original,Files.readAllBytes(file.toPath())));
    File stage=new File(p.stage,fileId);Files.write(stage.toPath(),new byte[]{9});
    File other=new File(root,"other");check(other.mkdir());refused(()->p.install(other));
    check(!new File(other,fileId).exists());
   }
   Files.write(file.toPath(),original);check(store.inspect(fileVersion).equals(data));
   byte[] zip=out.toByteArray();
   for(int i=0;i<100;i++){
    byte[] truncated=Arrays.copyOf(zip,random.nextInt(zip.length));
    refused(()->{try(Archive.Pending ignored=Archive.check(new ByteArrayInputStream(truncated),root,true)){}});
   }
   check(store.read().equals(data));
   System.out.println("PASS 500 writes with "+faults+" injected interruptions; stale writer, rotation, recovery, damage, attachment conflict, 100 truncated ZIPs");
  }finally{wipe(root);}
 }
}
