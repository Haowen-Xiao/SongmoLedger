package cn.weiye.ledger;
import java.net.URL;
public class ReleaseInfoTest {
 public static void main(String[] args)throws Exception{
  if(ReleaseInfo.compare("2.10.0","2.9.9")<=0||ReleaseInfo.compare("2.6.0","2.6.0")!=0||
     ReleaseInfo.compare("2.6.0","3.0.0")>=0)throw new AssertionError();
  if(ReleaseInfo.allowed(new URL("https://github.com.evil.test/"))||ReleaseInfo.allowed(new URL("http://github.com")))throw new AssertionError();
  if(args.length>0){
   ReleaseInfo r=ReleaseInfo.parse(java.nio.file.Files.readString(java.nio.file.Path.of(args[0])));
   System.out.println(r.version+" "+r.size+" "+r.sha);return;
  }
  String json="{draft:false,prerelease:false,tag_name:'v2.6.0',assets:[{name:'SongmoLedger-2.6.0.apk',size:50,state:'uploaded',digest:'sha256:"+"a".repeat(64)+"',browser_download_url:'"+ReleaseInfo.ROOT+"download/v2.6.0/SongmoLedger-2.6.0.apk'}]}";
  ReleaseInfo.parse(json);
  for(String s:new String[]{json.replace("false","true"),json.replace("2.6.0","02.6.0"),json.replace("50","0"),json.replace("sha256","md5"),json.replace("github.com","example.org")}){
   try{ReleaseInfo.parse(s);throw new AssertionError();}catch(java.io.IOException expected){}
  }
  System.out.println("Release parsing passed");
 }
}
