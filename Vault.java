package cn.weiye.ledger;

import java.io.*;
import java.security.SecureRandom;
import java.util.Arrays;
import javax.crypto.*;
import javax.crypto.spec.*;

// Versioned envelope for a complete ZIP. Bound memory even with large attachments.
final class Vault {
 static final int MAGIC=0x534d4231, BLOCK=1024*1024;
 private static SecretKey key(char[] password,byte[] salt)throws Exception{
  PBEKeySpec spec=new PBEKeySpec(password,salt,600000,256);
  try{return new SecretKeySpec(SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256").generateSecret(spec).getEncoded(),"AES");}
  finally{spec.clearPassword();}
 }
 private static byte[] frame(SecretKey key,long index,int size,byte[] in,boolean seal)throws Exception{
  // The random salt derives a fresh key per file. Each frame has a distinct counter.
  byte[] nonce=java.nio.ByteBuffer.allocate(12).putInt(MAGIC).putLong(index).array();
  Cipher cipher=Cipher.getInstance("AES/GCM/NoPadding");
  cipher.init(seal?Cipher.ENCRYPT_MODE:Cipher.DECRYPT_MODE,key,new GCMParameterSpec(128,nonce));
  cipher.updateAAD(java.nio.ByteBuffer.allocate(4).putInt(size).array());
  return cipher.doFinal(in,0,seal?size:size+16);
 }
 static void encrypt(InputStream in,OutputStream out,char[] password)throws Exception{
  if(password.length<10)throw new IOException("short passphrase");
  byte[] salt=new byte[32],buf=new byte[BLOCK];new SecureRandom().nextBytes(salt);
  DataOutputStream dest=new DataOutputStream(out);
  dest.writeInt(MAGIC);dest.write(salt);
  SecretKey k=key(password,salt);
  for(long i=0;;i++){
   int n=0,r;
   while(n<BLOCK&&(r=in.read(buf,n,BLOCK-n))!=-1)n+=r;
   dest.writeInt(n);dest.write(frame(k,i,n,buf,true));
   if(n==0)break; // authenticated end marker
  }
  Arrays.fill(buf,(byte)0);dest.flush();
 }
 static void decrypt(InputStream input,OutputStream out,char[] password,long max)throws Exception{
  DataInputStream in=new DataInputStream(input);
  if(in.readInt()!=MAGIC)throw new IOException("format");
  byte[] salt=new byte[32],buf=new byte[BLOCK+16];in.readFully(salt);
  SecretKey k=key(password,salt);
  for(long i=0;;i++){
   int n=in.readInt();
   if(n<0||n>BLOCK||(max-=n)<0)throw new IOException("size");
   in.readFully(buf,0,n+16);out.write(frame(k,i,n,buf,false));
   if(n==0)break;
  }
  if(in.read()!=-1)throw new IOException("trailing data");
 }
}
