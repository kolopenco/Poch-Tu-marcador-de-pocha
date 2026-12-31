import json, time, sys, traceback
from playwright.sync_api import sync_playwright
W='http://127.0.0.1:8791/'; M='http://127.0.0.1:8792'
INIT="localStorage.getItem('poch.endpoints')||localStorage.setItem('poch.endpoints',JSON.stringify({auth:'%s/auth',token:'%s/token',fs:'%s/fs'}));"%(M,M,M)
HELP="""
window.T={
 mk(names){const P=window.P;return names.map((n,i)=>{let p=P.st.players.find(x=>x.name===n);if(!p){p={id:P.newId('j')+i,name:n,color:P.nextColor(),created:Date.now()};P.st.players.push(p);}P.save();return p.id;});},
 game(ids,gid,opt){const E=Engine,P=window.P;opt=opt||{};const names={},colors={};ids.forEach(i=>{const p=P.player(i);names[i]=p.name;colors[i]=p.color});
  const r=E.defaultRules();r.seqType='custom';r.customSeq=opt.seq||'1,2,1';r.auctionMax=false;
  const g=E.newGame(P.newId('g')+Math.floor(Math.random()*1e6),r,'simple',ids,names,colors,opt.created||Date.now());
  for(const rd of g.rounds){ids.forEach((p,i)=>{E.res(rd,p).v=i===0?0:-1});E.save(g,rd,Date.now(),false);}
  g.status='completed';g.closed=true;g.ended=Date.now();if(gid)g.group=gid;P.st.games.push(g);P.save();if(gid)P.markGame(g);return g.id;},
 v(gid,r,p){const g=P.game(gid);return g?g.rounds[r].res[p].v:null}
};
"""
class Phone:
    def __init__(s,b,name):
        s.ctx=b.new_context(viewport={'width':390,'height':844},has_touch=True,is_mobile=True); s.ctx.add_init_script(INIT); s.name=name; s.errs=[]
        s.p=s.open()
    def open(s):
        p=s.ctx.new_page(); p.on('pageerror',lambda e:s.errs.append(str(e))); p.goto(W); p.wait_for_timeout(150); p.evaluate(HELP); return p
    def e(s,js,*a): return s.p.evaluate(js,*a)
    def reload(s): s.p.reload(); s.p.wait_for_timeout(700); s.p.evaluate(HELP)
def group(a,names=('Mich','Ana','Leo')):
    ids=a.e("n=>T.mk(n)",list(names))
    gid=a.e("async ids=>{const g=await P.createGroup({apiKey:'AIzaTEST-poch',projectId:'t'},'Pirolas',ids[0]);await P.addPlayersToGroup(g,ids);return g.id}",ids)
    return ids,gid
def join(b,a,gid,meIdx,ids):
    inv=a.e("g=>P.inviteLink(P.groupById(g))",gid)
    return b.e("""async ([inv,me])=>{const f=await P.joinFetch(P.parseInvite(inv));const m={};f.players.forEach(p=>m[p.id]=null);const r=await P.joinApply(f.g,m,me,null,'x');return r.error?String(r.error):'ok'}""",[inv,ids[meIdx]])
SY="g=>P.syncGroup(P.groupById(g)).then(r=>r,e=>'ERR '+e.message)"
def run(tests):
    with sync_playwright() as pw:
        b=pw.chromium.launch()
        for t in tests:
            print('\n###',t.__name__,'-',t.__doc__)
            try: t(b)
            except Exception: traceback.print_exc()
        b.close()
