package cn.weiye.ledger;
import java.io.*;
import java.util.*;
public class VaultTest {
 static final char[] PASS="演示口令-2026-🌲".toCharArray();
 static byte[] read(byte[] b,char[] k)throws Exception{
  ByteArrayOutputStream plain=new ByteArrayOutputStream();
  Vault.decrypt(new ByteArrayInputStream(b),plain,k,10000000);
  return plain.toByteArray();
 }
 static void reject(byte[] b,char[] k)throws Exception{
  try{read(b,k);throw new AssertionError();}catch(IOException|javax.crypto.AEADBadTagException expected){}
 }
 public static void main(String[] args)throws Exception{
  for(int n:new int[]{0,123,Vault.BLOCK,Vault.BLOCK+12}){
   byte[] original=new byte[n];new Random(42).nextBytes(original);
   ByteArrayOutputStream out=new ByteArrayOutputStream();
   Vault.encrypt(new ByteArrayInputStream(original),out,PASS);
   byte[] b=out.toByteArray();
   if(!Arrays.equals(original,read(b,PASS)))throw new AssertionError();
   reject(b,"wrong password".toCharArray());reject(Arrays.copyOf(b,b.length-20),PASS);
   reject(Arrays.copyOf(b,b.length+1),PASS);
   b[41]^=1;reject(b,PASS);
  }
  System.out.println("PASS encrypted backup round trip, wrong password, changed/truncated/trailing data");
 }
}
