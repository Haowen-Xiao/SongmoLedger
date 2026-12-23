package cn.weiye.ledger;
import android.content.SharedPreferences;
import android.security.keystore.*;
import android.util.Base64;
import java.security.KeyStore;
import javax.crypto.*;
import javax.crypto.spec.GCMParameterSpec;
import org.json.JSONObject;
import java.nio.charset.StandardCharsets;

// The WebView receives endpoint and model only. Bind the sealed key to its endpoint.
final class AgentConfig {
 static final String ALIAS="songmo-agent-v1";
 private final SharedPreferences prefs;
 AgentConfig(SharedPreferences p){prefs=p;}
 private SecretKey deviceKey(boolean create)throws Exception{
  KeyStore ks=KeyStore.getInstance("AndroidKeyStore");ks.load(null);
  if(ks.containsAlias(ALIAS))return (SecretKey)ks.getKey(ALIAS,null);
  if(!create)throw new java.io.IOException();
  KeyGenerator g=KeyGenerator.getInstance("AES","AndroidKeyStore");
  g.init(new KeyGenParameterSpec.Builder(ALIAS,KeyProperties.PURPOSE_ENCRYPT|KeyProperties.PURPOSE_DECRYPT)
   .setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).setKeySize(256).build());
  return g.generateKey();
 }
 synchronized String info(){
  try{return new JSONObject().put("url",prefs.getString("agentUrl","")).put("model",prefs.getString("agentModel","")).put("vision",vision()).toString();}
  catch(Exception e){return "{}";}
 }
 synchronized String vision(){return prefs.getString("agentVision","");}
 synchronized boolean set(String url,String model,String key,String vision){
  try{
   SharedPreferences.Editor e=prefs.edit();
   if(url.isEmpty()&&key.isEmpty()&&model.isEmpty())return e.remove("agentVision").remove("agentUrl").remove("agentModel").remove("agentIV").remove("agentSecret").commit();
   if(key.isEmpty()&&url.equals(prefs.getString("agentUrl",""))&&!url.isEmpty())
    key=secret(url,prefs.getString("agentModel",""),false);
   if(!url.matches("https://[a-zA-Z0-9.-]+(:[0-9]+)?/[a-zA-Z0-9_./-]+")||model.isEmpty()||key.isEmpty()||key.contains("\n")||key.contains("\r"))return false;
   java.net.URL endpoint=new java.net.URL(url);
   if(endpoint.getHost().isEmpty()||endpoint.getPort()>65535||endpoint.getPort()==0)return false;
   Cipher c=Cipher.getInstance("AES/GCM/NoPadding");c.init(Cipher.ENCRYPT_MODE,deviceKey(true));
   c.updateAAD(url.getBytes(StandardCharsets.UTF_8));
   byte[] b=c.doFinal(key.getBytes(StandardCharsets.UTF_8));
   return e.putString("agentVision",vision).putString("agentUrl",url).putString("agentModel",model).putString("agentIV",Base64.encodeToString(c.getIV(),2)).putString("agentSecret",Base64.encodeToString(b,2)).commit();
  }catch(Exception e){return false;}
 }
 synchronized String secret(String url,String model,boolean image)throws Exception{
  if(!url.equals(prefs.getString("agentUrl",""))||model.isEmpty()||!model.equals(image?vision():prefs.getString("agentModel","")))throw new java.io.IOException();
  Cipher c=Cipher.getInstance("AES/GCM/NoPadding");
  c.init(Cipher.DECRYPT_MODE,deviceKey(false),new GCMParameterSpec(128,Base64.decode(prefs.getString("agentIV",""),2)));
  c.updateAAD(url.getBytes(StandardCharsets.UTF_8));
  return new String(c.doFinal(Base64.decode(prefs.getString("agentSecret",""),2)),StandardCharsets.UTF_8);
 }
}
