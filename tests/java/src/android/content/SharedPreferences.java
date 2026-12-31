package android.content; import java.util.*;
public class SharedPreferences { public Map<String,Object> m=new TreeMap<>();
 public String getString(String k,String d){Object o=m.get(k);return o==null?d:(String)o;} public long getLong(String k,long d){Object o=m.get(k);return o==null?d:(Long)o;} public boolean contains(String k){return m.containsKey(k);} public Map<String,?> getAll(){return new TreeMap<>(m);}
 public Editor edit(){return new Editor();}
 public class Editor{ public Editor putString(String k,String v){if(v==null)m.remove(k);else m.put(k,v);return this;} public Editor putLong(String k,long v){m.put(k,v);return this;} public Editor remove(String k){m.remove(k);return this;} public void apply(){} public boolean commit(){return true;} } }
