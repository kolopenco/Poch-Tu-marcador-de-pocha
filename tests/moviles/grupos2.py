from t1 import *
def quitado(b):
    "Quitado: aviso una vez al abrir, volver con la misma identidad y sin perder lo pendiente"
    A=Phone(b,'A');ids,g=group(A);B=Phone(b,'B');join(B,A,g,1,ids);u=B.e("g=>P.groupById(g).uid",g);A.e("async([g,u])=>{await P.removeMember(P.groupById(g),u)}",[g,u])
    gm=B.e("([i,g])=>T.game(i,g)",[ids,g]);B.reload();print('aviso:',B.p.locator('.dialog h2').all_text_contents());B.p.screenshot(path='/tmp/quitado.png');B.reload();print('segunda vez:',B.p.locator('.dialog').count())
    B.e("g=>{P.selectTab(4);P.push(P.Groups())}",g);B.p.wait_for_timeout(100);print(B.p.locator('.lrow .s').first.text_content());B.p.locator('.lrow').first.click();B.p.wait_for_timeout(300);B.p.screenshot(path='/tmp/quitado2.png')
    print(join(B,A,g,1,ids),'misma identidad',u==B.e("g=>P.groupById(g).uid",g));A.e(SY,g);print('la partida pendiente llega:',A.e("g=>!!P.game(g)",gm),'errores',B.errs)
def borrados(b):
    "Borrado sin subir no reaparece; dos pestañas con grupo"
    A=Phone(b,'A');ids,g=group(A);gm=A.e("([i,g])=>T.game(i,g)",[ids,g]);A.e(SY,g);B=Phone(b,'B');join(B,A,g,1,ids)
    B.e("gm=>{const x=P.game(gm);P.markDeleted(x);P.st.games=P.st.games.filter(y=>y.id!==gm);P.save()}",gm)
    A.e("([gm,p])=>{const x=P.game(gm),r=x.rounds[1],s=Engine.snap(r);r.res[p].v=-2;Engine.commitEdit(x,r,s,1);P.markGame(x)}",[gm,ids[1]]);A.e(SY,g);print(B.e(SY,g),'B tiene',B.e("()=>P.st.games.length"));A.e(SY,g);print('A tiene',A.e("()=>P.st.games.length"))
    q=A.open();n=q.evaluate("([i,g])=>T.game(i,g)",[ids,g]);A.p.wait_for_timeout(200);print('pestaña 1 ve la nueva y lo pendiente:',A.e("([n,g])=>[!!P.game(n),P.groupById(g).pending]",[n,g]))
    A.e("n=>{P.st.games=P.st.games.filter(x=>x.id!==n);P.save()}",n);q.wait_for_timeout(200);print('la pestaña 2 la ve borrada:',q.evaluate("n=>!P.game(n)",n))
    # escrituras cruzadas sin que llegue el aviso
    q.evaluate("()=>{window.addEventListener=()=>{};P.st.players.push({id:'zz',name:'Zeta',color:1,created:1});}");A.e("()=>{P.st.players.push({id:'yy',name:'Ye',color:1,created:1});P.save()}");q.evaluate("()=>P.save()");A.p.wait_for_timeout(200);print('jugadores juntos:',A.e("()=>P.st.players.map(p=>p.name)"))
def partida_pestanas(b):
    "Partida en curso con dos pestañas, anotando en las dos"
    A=Phone(b,'A');ids=A.e("n=>T.mk(n)",['Mich','Ana','Leo']);A.e("()=>P.refresh()");A.p.locator('text=Nueva partida').click()
    for n in ('Mich','Ana','Leo'): A.p.locator('.pchip',has_text=n).click()
    for _ in range(3): A.p.locator('.foot .primary').click()
    q=A.open();q.locator('.pc').nth(0).locator('[data-a=plus]').click();A.p.wait_for_timeout(200);A.p.locator('.pc').nth(1).locator('[data-a=minus]').click();q.wait_for_timeout(200);q.locator('.pc').nth(2).locator('[data-a=minus]').click();A.p.wait_for_timeout(200)
    print([A.p.locator('.pc .val').nth(i).text_content() for i in range(3)],[q.locator('.pc .val').nth(i).text_content() for i in range(3)]);A.p.locator('text=Guardar ronda').click();q.wait_for_timeout(200);print(q.locator('.rlabel').text_content(),A.errs)
def danado(b):
    "Aviso de datos dañados"
    A=Phone(b,'A');A.e("n=>T.mk(n)",['Mich','Ana']);A.e("()=>localStorage.setItem('poch.v1',localStorage['poch.v1'].slice(0,-20))");A.p.reload();A.p.wait_for_timeout(500);A.p.screenshot(path='/tmp/danado.png');print(A.p.locator('.dialog h2').text_content())
    with A.p.expect_download() as d: A.p.locator('text=Guardar archivo').click()
    print('archivo:',d.value.suggested_filename);A.reload();print('no se repite:',A.p.locator('.dialog').count())
def desempate_ui(b):
    "Desempate completo tocando la pantalla"
    A=Phone(b,'A');ids=A.e("n=>T.mk(n)",['Mich','Ana','Leo']);A.e("""ids=>{const E=Engine,n={},c={};ids.forEach(i=>{n[i]=P.player(i).name;c[i]=P.player(i).color});const r=E.defaultRules();r.seqType='custom';r.customSeq='1,1,1';r.auctionMax=false;const g=E.newGame('gg',r,'simple',ids,n,c,Date.now());const s=(i,v)=>{ids.forEach((p,k)=>E.res(g.rounds[i],p).v=v[k]);E.save(g,g.rounds[i],1,false)};s(0,[1,-1,0]);s(1,[-1,1,0]);P.st.games.push(g);P.st.activeGame='gg';P.save();P.refresh()}""",ids)
    pc=A.p.locator('.pc');pc.nth(0).locator('[data-a=plus]').click();pc.nth(1).locator('[data-a=plus]').click();pc.nth(2).locator('[data-a=minus]').click();A.p.locator('text=Guardar ronda').click();A.p.wait_for_timeout(200);print(A.p.locator('.dialog h2').text_content());A.p.locator('.dialog .primary').click()
    pc.nth(0).locator('[data-a=minus]').click();pc.nth(1).locator('[data-a=plus]').click();pc.nth(1).locator('[data-a=plus]').click();A.p.wait_for_timeout(100);A.p.screenshot(path='/tmp/desempate.png');A.p.locator('text=Guardar ronda').click();A.p.wait_for_timeout(200);A.p.screenshot(path='/tmp/final.png');print(A.p.locator('.rank').all_text_contents())
    A.p.locator('text=Revisar rondas').click();A.p.wait_for_timeout(100);A.p.locator('text=Cerrar partida').count();A.e("()=>P.push(1&&P.GameScreen?P.GameTab():0)") if False else None;print(A.errs)
run([quitado,borrados,partida_pestanas,danado,desempate_ui])
