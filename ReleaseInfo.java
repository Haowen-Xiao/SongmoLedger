package cn.weiye.ledger;

import java.io.*;
import java.net.URL;
import org.json.*;

final class ReleaseInfo {
 static final String REPO="Haowen-Xiao/SongmoLedger";
 static final String API="https://api.github.com/repos/"+REPO+"/releases/latest";
 static final String ROOT="https://github.com/"+REPO+"/releases/";
 static final int MAX=350*1024*1024;
 final String version,notes,url,sha;
 final long size;
 private ReleaseInfo(String version,String notes,String url,String sha,long size){
  this.version=version;this.notes=notes;this.url=url;this.sha=sha;this.size=size;
 }
 static int[] parts(String v)throws IOException{
  if(!v.matches("(0|[1-9][0-9]{0,7})([.](0|[1-9][0-9]{0,7})){2}"))throw new IOException("version");
  String[] p=v.split("[.]");
  return new int[]{Integer.parseInt(p[0]),Integer.parseInt(p[1]),Integer.parseInt(p[2])};
 }
 static int compare(String a,String b)throws IOException{
  int[] x=parts(a),y=parts(b);
  for(int i=0;i<3;i++)if(x[i]!=y[i])return Integer.compare(x[i],y[i]);
  return 0;
 }
 static ReleaseInfo parse(String json)throws Exception{
  JSONObject r=new JSONObject(json);
  if(r.getBoolean("draft")||r.getBoolean("prerelease"))throw new IOException("not stable");
  String tag=r.getString("tag_name");
  if(!tag.startsWith("v"))throw new IOException("tag");
  String v=tag.substring(1);parts(v);
  String name="SongmoLedger-"+v+".apk",url=ROOT+"download/"+tag+"/"+name;
  JSONArray files=r.getJSONArray("assets");
  for(int i=0;i<files.length();i++){
   JSONObject f=files.getJSONObject(i);
   if(!name.equals(f.getString("name")))continue;
   long bytes=f.getLong("size");
   String digest=f.getString("digest");
   if(!"uploaded".equals(f.getString("state"))||!url.equals(f.getString("browser_download_url"))||
      !digest.matches("sha256:[a-f0-9]{64}")||bytes<=0||bytes>MAX)throw new IOException("asset");
   String notes=r.optString("body","").trim();
   if(notes.length()>420)notes=notes.substring(0,420)+"…";
   return new ReleaseInfo(v,notes,url,digest.substring(7),bytes);
  }
  throw new IOException("missing APK");
 }
 static boolean allowed(URL u){
  String h=u.getHost();
  return "https".equals(u.getProtocol())&&u.getUserInfo()==null&&(u.getPort()==-1||u.getPort()==443)
   &&("api.github.com".equals(h)||"github.com".equals(h)||"release-assets.githubusercontent.com".equals(h)||"objects.githubusercontent.com".equals(h));
 }
}
