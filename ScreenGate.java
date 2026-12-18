package cn.weiye.ledger;
import android.app.*;
import android.content.*;
import android.os.*;
import android.view.*;
import android.widget.*;
import android.hardware.biometrics.*;

final class ScreenGate {
 private final Main owner;
 private final SharedPreferences prefs;
 private final Button curtain;
 private boolean authenticating,changing;
 private CancellationSignal signal;
 ScreenGate(Main main){
  owner=main;prefs=main.getPreferences(0);
  curtain=new Button(main);curtain.setBackgroundColor(0xff104e4c);curtain.setTextColor(0xffffffff);
  curtain.setTextSize(18);curtain.setText("松墨账簿已锁定\n\n点击验证身份");
  curtain.setOnClickListener(v->prompt(false));
  main.addContentView(curtain,new ViewGroup.LayoutParams(-1,-1));
  update();
 }
 boolean enabled(){return prefs.getBoolean("screenGate",false);}
 boolean locked(){return curtain.getVisibility()==View.VISIBLE;}
 private void update(){
  if(enabled())owner.getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
  else owner.getWindow().clearFlags(WindowManager.LayoutParams.FLAG_SECURE);
  cover(enabled());
 }
 private void cover(boolean lock){
  owner.w.setVisibility(lock?View.INVISIBLE:View.VISIBLE);
  curtain.setVisibility(lock?View.VISIBLE:View.GONE);
  if(lock)curtain.requestFocus();
 }
 void stop(){if(enabled())cover(true);}
 void destroy(){if(signal!=null)signal.cancel();}
 void prompt(boolean toggle){
  if(authenticating||owner.isDestroyed())return;
  KeyguardManager km=owner.getSystemService(KeyguardManager.class);
  if(km==null||!km.isDeviceSecure()){
   Toast.makeText(owner,"请先在系统中设置锁屏密码，再回来验证",Toast.LENGTH_LONG).show();return;
  }
  changing=toggle;authenticating=true;
  try{
   if(Build.VERSION.SDK_INT>=30){biometric();return;}
   credential(km);
  }catch(Exception e){authenticating=false;Toast.makeText(owner,"无法启动系统验证",Toast.LENGTH_LONG).show();}
 }
 private void credential(KeyguardManager km){
  Intent i=km.createConfirmDeviceCredentialIntent("松墨账簿","请验证手机锁屏密码");
  if(i==null){authenticating=false;return;}
  owner.startActivityForResult(i,41);
 }
 @android.annotation.TargetApi(30)
 private void biometric(){
  signal=new CancellationSignal();
  new BiometricPrompt.Builder(owner).setTitle("验证身份 · 松墨账簿")
   .setAllowedAuthenticators(BiometricManager.Authenticators.BIOMETRIC_STRONG|BiometricManager.Authenticators.DEVICE_CREDENTIAL)
   .build().authenticate(signal,owner.getMainExecutor(),new BiometricPrompt.AuthenticationCallback(){
    public void onAuthenticationSucceeded(BiometricPrompt.AuthenticationResult result){finish(true);}
    public void onAuthenticationError(int code,CharSequence text){finish(false);}
   });
 }
 void finish(boolean ok){
  if(!authenticating||owner.isDestroyed())return;
  authenticating=false;
  if(!ok)return;
  if(changing){
   if(!prefs.edit().putBoolean("screenGate",!enabled()).commit()){owner.toast("设置未保存");return;}
   update();owner.js("refreshGate()");
  }
  cover(false);
 }
}
