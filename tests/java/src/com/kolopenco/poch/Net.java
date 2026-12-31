package com.kolopenco.poch;
import com.kolopenco.poch.Model.*; import java.util.*; import org.json.*;
public class Net {
  static class Ph implements Cloud.Host { List<Player> ps=new ArrayList<>(); Map<String,Game> gs=new LinkedHashMap<>(); List<Group> gr=new ArrayList<>();
    public List<Player> players(){return ps;} public Map<String,Game> games(){return gs;} public List<Group> groups(){return gr;} public void save(){} 
    public void main(Runnable r){ synchronized(this){r.run();} } }
  static int K=0;
  static Player pl(String n){Player p=new Player();p.id="j"+(K++);p.name=n;p.color=1;p.created=1;return p;}
  static Game game(Ph h,Group g){ Rules r=Backup.defaultRules(); r.seqType="custom"; r.customSeq="1,2,1"; r.auctionMax=false; List<String> o=new ArrayList<>(); Map<String,String> n=new HashMap<>(); Map<String,Integer> c=new HashMap<>(); for(Player p:h.ps){o.add(p.id);n.put(p.id,p.name);c.put(p.id,1);}
    Game x=Engine.newGame("g"+(K++),r,"simple",o,n,c,1); for(Round rd:x.rounds){int i=0;for(String p:o)rd.r(p).v=(i++==0)?0:-1;Engine.save(x,rd,1,false);} x.status="completed"; x.group=g.id; h.gs.put(x.id,x); Cloud.markGame(h,x); return x;}
  static void edit(Ph h,Game x,int rn,String p,int v){Round r=x.rounds.get(rn);Snap s=r.snap();r.r(p).v=v;Engine.commitEdit(x,r,s,System.currentTimeMillis());Cloud.markGame(h,x);}
  static Ph join(Ph a,Group g,int me) throws Exception{Ph b=new Ph();Group inv=Cloud.parseInvite(Cloud.inviteText(g));Cloud.JoinData d=Cloud.joinFetch(b,inv);Map<String,String> m=new HashMap<>();for(Player p:d.players)m.put(p.id,null);Cloud.SyncResult r=Cloud.joinApply(b,d.group,m,a.ps.get(me).id,null,"x");if(r.error!=null)System.out.println("join: "+r.error);return b;}
  static Object v(Ph h,String g,int r,String p){Game x=h.gs.get(g);return x==null?"NO ESTÁ":x.rounds.get(r).res.get(p).v;}
  public static void main(String[] a) throws Exception { String M="http://127.0.0.1:"+a[0]; Cloud.AUTH=M+"/auth";Cloud.TOKEN=M+"/token";Cloud.FS=M+"/fs";
    Ph A=new Ph();for(String n:new String[]{"Mich","Ana","Leo"})A.ps.add(pl(n));
    Group g=Cloud.createGroup(A,"AIzaTEST-poch","t","Pirolas",A.ps.get(0).id); for(Player p:A.ps)g.dirtyPlayers.add(p.id);Cloud.syncGroup(A,g);
    Ph B=join(A,g,1);Group gb=B.gr.get(0);String ana=A.ps.get(1).id,leo=A.ps.get(2).id;
    Game x=game(A,g);
    // 1 corregir durante la subida (se corrige entre «preparar» y «quitar de pendientes»)
    final Ph fa=A; final int[] n={0}; Ph spy=new Ph(){ public void main(Runnable r){ n[0]++; if(n[0]==2) edit(fa,x,1,ana,-2); r.run(); } }; spy.ps=A.ps;spy.gs=A.gs;spy.gr=A.gr;
    Cloud.syncGroup(spy,g);Cloud.syncGroup(A,g);Cloud.syncGroup(B,gb);
    System.out.println("1 corregir durante la subida: A="+v(A,x.id,1,ana)+" B="+v(B,x.id,1,ana)+" pendientes="+g.pending);
    // 2 conflicto
    Game y=game(A,g);Cloud.syncGroup(A,g);Cloud.syncGroup(B,gb);edit(A,y,1,ana,-2);edit(B,B.gs.get(y.id),1,leo,-2);Cloud.syncGroup(B,gb);Cloud.syncGroup(A,g);Cloud.syncGroup(B,gb);
    System.out.println("2 conflicto: A Ana="+v(A,y.id,1,ana)+" Leo="+v(A,y.id,1,leo)+" | B Ana="+v(B,y.id,1,ana)+" Leo="+v(B,y.id,1,leo));
    // 4 nombre y clave
    Cloud.rename(A,g,"Nuevo");Cloud.rotateKey(A,g);Cloud.syncGroup(B,gb);System.out.println("4 B ve nombre="+gb.name+" misma clave="+gb.key.equals(g.key));
    Ph D=join(B,gb,2);System.out.println("  D entra con la invitacion de B: partidas="+D.gs.size());
    // 5 misma identidad
    Ph C=new Ph();for(Player p:B.ps)C.ps.add(Json.player(Json.player(p)));for(Game q:B.gs.values())C.gs.put(q.id,Json.game(Json.game(q)));Group gc=Json.group(Json.group(gb));C.gr.add(gc);
    edit(B,B.gs.get(y.id),0,ana,0);Cloud.syncGroup(B,gb);Cloud.syncGroup(C,gc);System.out.println("5 misma identidad: B="+v(B,y.id,0,ana)+" C="+v(C,y.id,0,ana));
    // 6 jugador borrado
    B.ps.removeIf(p->p.id.equals(leo));B.gs.clear();gb.lastGames=null;Cloud.syncGroup(B,gb);System.out.println("6 jugador borrado reaparece: "+(B.ps.size()==3)+" partidas="+B.gs.size());
    // 7 borrado sin subir no vuelve a aparecer; borrado posterior gana a correccion anterior
    Game z=B.gs.get(x.id);Cloud.markDeleted(B,z);B.gs.remove(z.id);edit(A,A.gs.get(x.id),1,leo,-2);Cloud.syncGroup(A,g);Cloud.SyncResult r=Cloud.syncGroup(B,gb);Cloud.syncGroup(A,g);System.out.println("7 borrado: B="+B.gs.containsKey(x.id)+" nuevas="+r.newGames+" A="+A.gs.containsKey(x.id));
    // 8 quitado y vuelta
    Game w=game(B,gb);Cloud.removeMember(A,g,gb.uid);for(int k=0;k<2;k++)try{Cloud.syncGroup(B,gb);}catch(Cloud.CloudException e){System.out.println("8 quitado: aviso="+e.kicked+" "+(e.gone?"sin acceso":""));}
    Group inv=Cloud.parseInvite(Cloud.inviteText(g));Cloud.JoinData d=Cloud.joinFetch(B,inv);Map<String,String> m=new HashMap<>();for(Player p:d.players)m.put(p.id,null);Cloud.joinApply(B,d.group,m,ana,null,"x");Cloud.syncGroup(A,g);System.out.println("  vuelve con la misma identidad="+gb.uid.equals(d.group.uid)+" su partida pendiente llega="+A.gs.containsKey(w.id)+" moviles="+Cloud.members(A,g).size());
    // 9 Store: sustituir por copia antigua sin grupos y con grupos
    Store st=Store.get(new android.content.Context());st.players.addAll(A.ps);st.groups.addAll(A.gr);st.games.putAll(A.gs);st.saveAll();
    Cloud.Host hs=new Cloud.Host(){public List<Player> players(){return st.players;}public Map<String,Game> games(){return st.games;}public List<Group> groups(){return st.groups;}public void save(){st.saveAll();}public void main(Runnable q){q.run();}};
    int had=st.games.size();Backup.Data old=st.snapshot();old.games.clear();old.players.remove(1);String t=Backup.build(old,"t",1).toString();
    boolean ok=st.replaceAll(Backup.parse(t),true);int zero=st.games.size();Cloud.syncGroup(hs,st.groups.get(0));System.out.println("9 copia vieja CON grupos: verificada="+ok+" "+had+" -> "+zero+" -> "+st.games.size()+" jugadores="+st.players.size());
    old.groups=null;ok=st.replaceAll(Backup.parse(Backup.build(old,"t",1).toString()),true);Cloud.syncGroup(hs,st.groups.get(0));System.out.println("  copia SIN grupos: verificada="+ok+" -> "+st.games.size()+" jugadores="+st.players.size());
    ok=st.replaceAll(st.prevData(),true);System.out.println("  recuperar anteriores: "+ok+" -> "+st.games.size());
  } }
