package cn.weiye.ledger;
import java.io.IOException;
import java.util.List;
import org.json.*;

// Keep the API payload independent of the ledger. Images are re-encoded locally.
final class ModelIO {
 static boolean responses(String endpoint){return endpoint.matches(".*/responses/?$");}
 static JSONObject request(String url,String model,String rules,String text,List<String> images)throws Exception{
  boolean responses=responses(url);
  JSONArray messages=new JSONArray().put(new JSONObject().put("role","system").put("content",rules));
  JSONObject user=new JSONObject().put("role","user");
  if(images.isEmpty())user.put("content",text);
  else{
   JSONArray parts=new JSONArray().put(new JSONObject().put("type",responses?"input_text":"text")
    .put("text",text.isEmpty()?"从下列单据页面提取指定字段。":text));
   for(String image:images){
    String data="data:image/jpeg;base64,"+image;
    parts.put(new JSONObject().put("type",responses?"input_image":"image_url")
     .put("image_url",responses?data:new JSONObject().put("url",data)));
   }
   user.put("content",parts);
  }
  JSONObject body=new JSONObject().put("model",model).put(responses?"input":"messages",messages.put(user));
  if(responses)body.put("store",false);
  return body;
 }
 static String answer(String url,String json)throws Exception{
  JSONObject result=new JSONObject(json);
  if(!responses(url)){
   JSONObject choice=result.getJSONArray("choices").getJSONObject(0);
   if("length".equals(choice.optString("finish_reason")))throw new IOException();
   Object content=choice.getJSONObject("message").get("content");
   if(content instanceof String)return (String)content;
  }else{
   if(!"completed".equals(result.optString("status","completed")))throw new IOException();
   JSONArray output=result.getJSONArray("output");
   for(int i=0;i<output.length();i++){
    JSONObject msg=output.getJSONObject(i);
    if(!"message".equals(msg.optString("type")))continue;
    JSONArray parts=msg.getJSONArray("content");
    for(int j=0;j<parts.length();j++){
     JSONObject p=parts.getJSONObject(j);
     if("output_text".equals(p.optString("type")))return p.getString("text");
    }
   }
  }
  throw new IOException();
 }
}
