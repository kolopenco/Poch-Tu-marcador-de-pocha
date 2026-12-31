package com.kolopenco.poch;
import org.json.*; import java.nio.file.*; import java.util.*;
public class Fuzz { public static void main(String[] a) throws Exception {
  JSONArray in=new JSONArray(new String(Files.readAllBytes(Paths.get(a[0])),"UTF-8")); int bad=0; Map<String,Integer> why=new TreeMap<>();
  for(int i=0;i<in.length();i++){ JSONObject c=in.getJSONObject(i); Model.Game g=Json.game(c.getJSONObject("game")); JSONObject o=new JSONObject();
    JSONArray st=new JSONArray(); for(Engine.Rank r:Engine.standings(g)) st.put(r.pid+":"+r.total+":"+r.pos); o.put("st",st);
    JSONArray pr=new JSONArray(); for(Model.Round rd:g.rounds) pr.put(new JSONArray(Engine.problems(g,rd))); o.put("pr",pr);
    o.put("lead",new JSONArray(Engine.leaders(g))); o.put("fin",Engine.finished(g)); o.put("cur",Engine.current(g)); o.put("win",new JSONArray(Engine.winners(g)));
    JSONArray ed=new JSONArray(); for(Model.Round rd:g.rounds) ed.put(new JSONArray(new TreeSet<>(Engine.editedPlayers(g,rd)))); o.put("ed",ed);
    JSONArray ss=new JSONArray(); for(String p:g.order){Engine.PStats s=Engine.stats(Collections.singletonList(g),p); ss.put(s.games+","+s.completed+","+Math.round(s.wins*1000)+","+s.lasts+","+s.posSum+","+s.pointsSum+","+s.rounds+","+s.hits+","+s.misses+","+s.fullRounds+","+s.bidSum+","+s.madeSum+","+s.aucPlayed+","+s.aucWon+","+s.aucWonHit);} o.put("ss",ss);
    o.put("json",Json.game(g));
    JSONObject e=c.getJSONObject("exp"); for(String k:e.keySet()){ boolean same = k.equals("json")? e.getJSONObject(k).similar(o.getJSONObject(k)) : String.valueOf(e.get(k)).equals(String.valueOf(o.get(k))); if(!same){bad++; why.merge(k,1,Integer::sum); if(why.get(k)<=2) System.out.println(k+"\n  web  "+e.get(k)+"\n  java "+o.get(k));}}
  } System.out.println(in.length()+" partidas, diferencias: "+bad+" "+why); } }
