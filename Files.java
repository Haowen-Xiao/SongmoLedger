package cn.weiye.ledger;
import android.content.*;
import android.net.Uri;
import android.database.*;
import android.os.ParcelFileDescriptor;
import android.provider.OpenableColumns;
import java.io.*;
public class Files extends ContentProvider {
 public boolean onCreate(){return true;}
 private boolean updateUri(Uri u){return "/update/songmo-update.apk".equals(u.getEncodedPath());}
 private File path(Uri u){
   if(updateUri(u))return new File(getContext().getCacheDir(),"songmo-update.apk");
   String id=u.getLastPathSegment();
   if(id==null||!id.matches("[a-f0-9-]{36}")) throw new IllegalArgumentException();
   java.util.List<String> parts=u.getPathSegments();
   if(parts.size()==3&&parts.get(0).equals("trial")&&parts.get(1).matches("[a-f0-9-]{36}"))return new File(new File(getContext().getCacheDir(),parts.get(1)),id);
   if(parts.size()!=1)throw new IllegalArgumentException();
   return new File(getContext().getFilesDir(),id);
 }
 public ParcelFileDescriptor openFile(Uri u,String mode)throws FileNotFoundException{
   if(!"r".equals(mode))throw new FileNotFoundException();
   return ParcelFileDescriptor.open(path(u),ParcelFileDescriptor.MODE_READ_ONLY);
 }
 public String getType(Uri u){if(updateUri(u))return "application/vnd.android.package-archive";String s=u.getQueryParameter("type");return s==null?"application/octet-stream":s;}
 public Cursor query(Uri u,String[] p,String s,String[] a,String order){
   if(p==null)p=new String[]{OpenableColumns.DISPLAY_NAME,OpenableColumns.SIZE};
   MatrixCursor m=new MatrixCursor(p);MatrixCursor.RowBuilder r=m.newRow();
   for(String k:p)if(k.equals(OpenableColumns.SIZE))r.add(path(u).length());else if(k.equals(OpenableColumns.DISPLAY_NAME)) r.add(updateUri(u)?"SongmoLedger.apk":u.getQueryParameter("name"));else r.add(null);
   return m;
 }
 public Uri insert(Uri u,ContentValues v){throw new UnsupportedOperationException();}
 public int update(Uri u,ContentValues v,String s,String[] a){throw new UnsupportedOperationException();}
 public int delete(Uri u,String s,String[] a){throw new UnsupportedOperationException();}
}
