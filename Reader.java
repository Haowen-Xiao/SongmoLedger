package cn.weiye.ledger;
import android.content.Context;
import android.graphics.*;
import android.graphics.pdf.PdfRenderer;
import android.os.ParcelFileDescriptor;
import ai.onnxruntime.*;
import java.util.*;
import java.io.*;
import java.nio.*;
import java.util.zip.*;
import org.xmlpull.v1.XmlPullParser;

final class Reader implements AutoCloseable {
 final Context ctx;
 OrtEnvironment env;
 OrtSession det,rec;
 String[] alphabet;
 Reader(Context c){ctx=c;}
 byte[] asset(String name)throws Exception{
  try(InputStream i=ctx.getAssets().open(name);ByteArrayOutputStream o=new ByteArrayOutputStream()){
   Main.copy(i,o,16000000);return o.toByteArray();
  }
 }
 void init()throws Exception{
  if(rec!=null)return;
  env=OrtEnvironment.getEnvironment();
  try(OrtSession.SessionOptions opt=new OrtSession.SessionOptions()){
   opt.setIntraOpNumThreads(2);
   opt.setCPUArenaAllocator(false);
   alphabet=new String(asset("alphabet.txt"),"UTF-8").split("\n");
   det=env.createSession(asset("det.onnx"),opt);
   rec=env.createSession(asset("rec.onnx"),opt);
  }
 }
 // Keep scratch space local to a single import, never to the activity.
 private FloatBuffer input;
 private int[] pixels;
 private float[] channel;
 private final float[] means={.485f,.456f,.406f},std={.229f,.224f,.225f};
 public void close()throws Exception{
  input=null;pixels=null;channel=null;
  try{if(det!=null)det.close();}finally{if(rec!=null)rec.close();}
 }
 float[][] run(Bitmap bmp,int w,int h,boolean detect)throws Exception{
  int n=w*h;
  if(input==null||input.capacity()<n*3)
   input=ByteBuffer.allocateDirect(n*3*4).order(ByteOrder.nativeOrder()).asFloatBuffer();
  input.clear();input.limit(n*3);
  if(pixels==null||pixels.length<w){pixels=new int[w];channel=new float[w];}
  Bitmap scaled=Bitmap.createScaledBitmap(bmp,w,h,true);
  try{
   for(int y=0;y<h;y++){
    scaled.getPixels(pixels,0,w,0,y,w,1);
    for(int ch=0;ch<3;ch++){
     int base=ch*n+y*w;
     for(int x=0;x<w;x++){
      float v=((pixels[x]>>(8*ch))&255)/255f;
      channel[x]=detect?(v-means[ch])/std[ch]:2*v-1;
     }
     input.position(base);input.put(channel,0,w);
    }
   }
   input.rewind();
  }finally{if(scaled!=bmp)scaled.recycle();}
  OrtSession session=detect?det:rec;
  try(OnnxTensor t=OnnxTensor.createTensor(env,input,new long[]{1,3,h,w});
   OrtSession.Result r=session.run(Collections.singletonMap(session.getInputNames().iterator().next(),t))){
   Object a=r.get(0).getValue();
   return detect?((float[][][][])a)[0][0]:((float[][][])a)[0];
  }
 }
 // Connected components on the DB probability map. Read roughly horizontal text in row order.
 List<Rect> boxes(float[][] map,int width,int height){
  int h=map.length,w=map[0].length;
  int[] queue=new int[w*h];
  List<Rect> boxes=new ArrayList<>();
  for(int i=0;i<w*h;i++){
   if(map[i/w][i%w]<.36f)continue;
   int count=1,l=w,t=h,r=0,b=0;queue[0]=i;map[i/w][i%w]=0;
   for(int k=0;k<count;k++){
    int x=queue[k]%w,y=queue[k]/w;
    l=Math.min(l,x);r=Math.max(r,x);t=Math.min(t,y);b=Math.max(b,y);
    for(int yy=Math.max(0,y-1);yy<=Math.min(y+1,h-1);yy++)
     for(int xx=Math.max(0,x-1);xx<=Math.min(w-1,x+1);xx++)
      if(map[yy][xx]>=.36f){map[yy][xx]=0;queue[count++]=yy*w+xx;}
   }
   if(count<12||r-l<3||b-t<2||b-t>(r-l)*2)continue;
   int pad=Math.max(2,Math.round((b-t+1)*.65f));
   boxes.add(new Rect(Math.max(0,l-pad)*width/w,Math.max(0,t-pad)*height/h,Math.min(w,r+pad+1)*width/w,Math.min(h,b+pad+1)*height/h));
  }
  boxes.sort(Comparator.comparingInt(Rect::centerY));
  for(int i=0;i<boxes.size();){
   int j=i+1;Rect first=boxes.get(i);
   while(j<boxes.size()&&boxes.get(j).centerY()-first.centerY()<first.height()*.45)j++;
   boxes.subList(i,j).sort(Comparator.comparingInt(a->a.left));i=j;
  }
  return boxes;
 }
 String scan(Bitmap image)throws Exception{
  init();
  int w=image.getWidth(),h=image.getHeight();float scale=960f/Math.max(w,h);
  float[][] map=run(image,32*Math.max(1,Math.round(w*scale/32)),32*Math.max(1,Math.round(h*scale/32)),true);
  StringBuilder out=new StringBuilder();int lines=0;Rect anchor=null;
  for(Rect box:boxes(map,w,h)){
   if(box.isEmpty())continue;
   if(++lines>100){out.append("\n[本页仅识别前100个文字块]");break;}
   Bitmap crop=Bitmap.createBitmap(image,box.left,box.top,box.width(),box.height());
   float[][] logits;
   try{logits=run(crop,Math.min(960,Math.max(32,48*box.width()/box.height())),48,false);}
   finally{if(crop!=image)crop.recycle();}
   StringBuilder line=new StringBuilder();int last=0;
   for(float[] row:logits){
    int index=0;for(int j=1;j<row.length;j++)if(row[j]>row[index])index=j;
    if(index!=0&&last!=index&&index<=alphabet.length)line.append(alphabet[index-1]);
    last=index;
   }
   if(line.length()>0){
    // Keep horizontally aligned labels, values and table cells on one row.
    if(anchor==null||Math.abs(box.centerY()-anchor.centerY())>=anchor.height()*.45f){
     if(anchor!=null)out.append('\n');
     anchor=box;
    }else out.append('\t');
    out.append(line);
   }
  }
  return out.toString();
 }
 interface PageConsumer {void accept(Bitmap image)throws Exception;}
 String extract(File file,String name,String type)throws Exception{
  return extract(file,name,type,null);
 }
 String extract(File file,String name,String type,PageConsumer pagesOut)throws Exception{
  String n=name.toLowerCase(Locale.ROOT);
  if(n.endsWith(".pdf")||type.equals("application/pdf")){
   StringBuilder out=new StringBuilder();
   try(PdfRenderer pdf=new PdfRenderer(ParcelFileDescriptor.open(file,ParcelFileDescriptor.MODE_READ_ONLY))){
    int pages=pdf.getPageCount();
    for(int i=0;i<Math.min(pages,4);i++)try(PdfRenderer.Page p=pdf.openPage(i==3?pages-1:i)){
     float ratio=1800f/Math.max(p.getWidth(),p.getHeight());
     Bitmap b=Bitmap.createBitmap(Math.max(1,(int)(ratio*p.getWidth())),Math.max(1,(int)(ratio*p.getHeight())),Bitmap.Config.ARGB_8888);
     try{
      b.eraseColor(Color.WHITE);p.render(b,null,null,PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY);
      if(pagesOut!=null)pagesOut.accept(b);else out.append(scan(b)).append("\n\n");
     }finally{b.recycle();}
    }
    if(pages>4)out.insert(0,"[仅识别前3页和末页]\n");
   }
   return out.toString();
  }
  if(pagesOut==null&&n.endsWith(".docx")){
   try(ZipInputStream z=new ZipInputStream(new FileInputStream(file))){
    ZipEntry e;int budget=8000000;
    while((e=z.getNextEntry())!=null){
     ByteArrayOutputStream buf=new ByteArrayOutputStream();
     budget-=Main.copy(z,buf,budget);
     if(!"word/document.xml".equals(e.getName()))continue;
     XmlPullParser x=android.util.Xml.newPullParser();
     x.setInput(new ByteArrayInputStream(buf.toByteArray()),null);
     StringBuilder text=new StringBuilder();
     while(x.next()!=XmlPullParser.END_DOCUMENT&&text.length()<24000){
      if(x.getEventType()==XmlPullParser.START_TAG&&"t".equals(x.getName()))text.append(x.nextText());
      if(x.getEventType()==XmlPullParser.END_TAG){
       if("p".equals(x.getName()))text.append('\n');
       if("tc".equals(x.getName())){
        if(text.length()>0&&text.charAt(text.length()-1)=='\n')text.setLength(text.length()-1);
        text.append('\t');
       }
       if("tr".equals(x.getName()))text.append('\n');
      }
     }
     return text.toString();
    }
   }
  }
  if(n.endsWith(".txt")||type.equals("text/plain")){
   try(InputStream i=new FileInputStream(file);ByteArrayOutputStream o=new ByteArrayOutputStream()){
    Main.copy(i,o,2000000);return o.toString("UTF-8");
   }
  }
  BitmapFactory.Options opt=new BitmapFactory.Options();opt.inJustDecodeBounds=true;
  BitmapFactory.decodeFile(file.getPath(),opt);opt.inJustDecodeBounds=false;opt.inSampleSize=1;
  while(Math.max(opt.outWidth,opt.outHeight)/opt.inSampleSize>2400)opt.inSampleSize*=2;
  Bitmap b=BitmapFactory.decodeFile(file.getPath(),opt);
  if(b==null)return "";
  try{
   if(b.hasAlpha()){
    Bitmap white=Bitmap.createBitmap(b.getWidth(),b.getHeight(),Bitmap.Config.ARGB_8888);
    try{white.eraseColor(Color.WHITE);new Canvas(white).drawBitmap(b,0,0,null);}
    catch(RuntimeException e){white.recycle();throw e;}
    b.recycle();b=white;
   }
   if(pagesOut!=null){pagesOut.accept(b);return "";}
   return scan(b);
  }finally{b.recycle();}
 }
}
