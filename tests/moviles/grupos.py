from t1 import *
def restore_old(b):
    "Sustituir con copia sin grupos / vieja: vuelven las partidas del grupo?"
    A=Phone(b,'A');ids,g=group(A)
    old=A.e("()=>{const x=Engine.buildBackup(P.snapshot(),'x',1);delete x.groups;return x}")
    oldg=A.e("()=>Engine.buildBackup(P.snapshot(),'x',1)")
    B=Phone(b,'B');print(join(B,A,g,1,ids))
    for i in range(3): B.e("([i,g])=>T.game(i,g)",[ids,g])
    B.e(SY,g);A.e(SY,g);print('A antes',A.e("()=>P.st.games.length"))
    A.e("o=>P.replaceAll(Engine.parseBackup(JSON.stringify(o)),true)",old);print(A.e(SY,g));print('A tras copia SIN grupos + sync:',A.e("()=>P.st.games.length"),'jug',A.e("()=>P.st.players.length"))
    A.e("()=>P.replaceAll(Engine.parseBackup(JSON.stringify(P.st.prevData)),true)");A.e(SY,g);print('recuperar anteriores:',A.e("()=>P.st.games.length"))
    A.e("o=>P.replaceAll(Engine.parseBackup(JSON.stringify(o)),true)",oldg);A.e(SY,g);print('A tras copia vieja CON grupos + sync:',A.e("()=>P.st.games.length"))
def stale_review(b):
    "Corregir ronda desde Historial mientras llega del grupo la misma partida"
    A=Phone(b,'A');ids,g=group(A);gm=A.e("([i,g])=>T.game(i,g)",[ids,g]);A.e(SY,g)
    B=Phone(b,'B');join(B,A,g,1,ids)
    A.e("gm=>{P.selectTab(1);P.push(P.HistoryDetail(gm));P.push(P.GameScreen(P.game(gm),true,1,true))}",gm)
    # B corrige otra ronda (0) y sube
    B.e("([gm,p,g])=>{const x=P.game(gm),r=x.rounds[0],s=Engine.snap(r);r.res[p].v=-1;Engine.commitEdit(x,r,s,Date.now());P.markGame(x);return P.syncGroup(P.groupById(g))}",[gm,ids[0],g])
    A.p.locator('.pc').nth(1).locator('[data-a=minus]').click();A.p.wait_for_timeout(100)
    print('pantalla editando?',A.p.locator('text=Guardar cambios').count()); 
    A.e("()=>P.syncQuiet(false)");A.p.wait_for_timeout(200)
    A.p.locator('text=Guardar cambios').click();A.p.wait_for_timeout(900)
    print('toast',A.p.locator('#toast').text_content());print('valor corregido en pantalla/guardado: esperado -2, guardado =',A.e("([g,p])=>T.v(g,1,p)",[gm,ids[1]]), 'localStorage',A.e("([g,p])=>JSON.parse(localStorage['poch.v1']).games.find(x=>x.id===g).rounds[1].res[p].v",[gm,ids[1]]))
def edit_leak(b):
    "Corrección a medias abandonada tocando la pestaña"
    A=Phone(b,'A');ids=A.e("n=>T.mk(n)",['Mich','Ana','Leo']);gm=A.e("i=>T.game(i,null)",ids)
    A.e("gm=>{P.selectTab(1);P.push(P.HistoryDetail(gm));P.push(P.GameScreen(P.game(gm),true,1,true))}",gm)
    A.p.locator('.pc').nth(1).locator('[data-a=minus]').click()
    A.p.locator('#nav button').nth(1).click();A.p.wait_for_timeout(100)
    print('tras salir sin guardar: valor',A.e("([g,p])=>T.v(g,1,p)",[gm,ids[1]]),'(era -1) revs',A.e("g=>(P.game(g).rounds[1].revs||[]).length",gm))
    A.e("()=>P.save()");A.reload();print('tras otro guardado y reabrir:',A.e("([g,p])=>T.v(g,1,p)",[gm,ids[1]]))
def edit_mid_upload(b):
    "Corregir mientras se sube la misma partida"
    A=Phone(b,'A');ids,g=group(A);B=Phone(b,'B');join(B,A,g,1,ids)
    gm=A.e("([i,g])=>T.game(i,g)",[ids,g])
    import re
    def slow(route): time.sleep(0.0); route.fetch and None
    A.e("""()=>{const f=window.fetch;window.fetch=async(u,o)=>{if(String(u).includes(':commit'))await new Promise(r=>setTimeout(r,600));return f(u,o)}}""")
    A.e("""async([gm,p,g])=>{const s=P.syncGroup(P.groupById(g));await new Promise(r=>setTimeout(r,300));const x=P.game(gm),r=x.rounds[1],sn=Engine.snap(r);r.res[p].v=-2;Engine.commitEdit(x,r,sn,Date.now());P.markGame(x);await s;await P.syncGroup(P.groupById(g));}""",[gm,ids[1],g])
    B.e(SY,g);print('A tiene',A.e("([g,p])=>T.v(g,1,p)",[gm,ids[1]]),'B tiene',B.e("([g,p])=>T.v(g,1,p)",[gm,ids[1]]),'pendientes A',A.e("g=>P.groupById(g).pending.length",g))
def two_tabs(b):
    "Dos pestañas de la web a la vez"
    A=Phone(b,'A');ids=A.e("n=>T.mk(n)",['Mich','Ana']);p1=A.p;p2=A.open()
    p2.evaluate("i=>T.game(i,null)",ids);print('partidas guardadas por pestaña 2:',p2.evaluate("()=>JSON.parse(localStorage['poch.v1']).games.length"))
    p1.evaluate("()=>P.save()");p2.reload();p2.wait_for_timeout(200);print('tras guardar algo la pestaña 1 y reabrir:',p2.evaluate("()=>P.st.games.length"))
def rename_rotate(b):
    "Cambiar nombre e invitación: lo ven los demás?"
    A=Phone(b,'A');ids,g=group(A);B=Phone(b,'B');join(B,A,g,1,ids)
    A.e("g=>P.renameGroup(P.groupById(g),'Nuevo nombre')",g);A.e("g=>P.rotateKey(P.groupById(g))",g);B.e(SY,g)
    print('B ve nombre:',B.e("g=>P.groupById(g).name",g),'| misma clave:',B.e("g=>P.groupById(g).key",g)==A.e("g=>P.groupById(g).key",g))
    C=Phone(b,'C');
    try: print('C con invitación de B:',join(C,B,g,2,ids))
    except Exception as e: print('C con invitación de B: ERROR',str(e)[:120])
def conflict(b):
    "Corrección vieja sin subir pisa otra más reciente"
    A=Phone(b,'A');ids,g=group(A);gm=A.e("([i,g])=>T.game(i,g)",[ids,g]);A.e(SY,g);B=Phone(b,'B');join(B,A,g,1,ids)
    ed="([gm,p,v,rn])=>{const x=P.game(gm),r=x.rounds[rn],s=Engine.snap(r);r.res[p].v=v;Engine.commitEdit(x,r,s,Date.now());P.markGame(x)}"
    A.e(ed,[gm,ids[1],-2,1]);time.sleep(.05);B.e(ed,[gm,ids[2],-2,1]);B.e(SY,g);A.e(SY,g);B.e(SY,g)
    for n,X in(('A',A),('B',B)): print(n,'Ana',X.e("([g,p])=>T.v(g,1,p)",[gm,ids[1]]),'Leo',X.e("([g,p])=>T.v(g,1,p)",[gm,ids[2]]))
def deleted_player(b):
    "Borro un jugador del grupo sin partidas y luego llega una partida suya"
    A=Phone(b,'A');ids,g=group(A);B=Phone(b,'B');join(B,A,g,1,ids)
    A.e("p=>{P.st.players=P.st.players.filter(x=>x.id!==p);P.save()}",ids[2]);B.e("([i,g])=>T.game(i,g)",[ids,g]);B.e(SY,g);A.e(SY,g)
    print('partidas A',A.e("()=>P.st.games.length"),'jugadores A',A.e("()=>P.st.players.map(p=>p.name)"))
def same_identity(b):
    "Copia restaurada en un segundo móvil: se ven las correcciones?"
    A=Phone(b,'A');ids,g=group(A);gm=A.e("([i,g])=>T.game(i,g)",[ids,g]);A.e(SY,g)
    bk=A.e("()=>JSON.stringify(Engine.buildBackup(P.snapshot(),'x',1))");B=Phone(b,'B');B.e("t=>P.replaceAll(Engine.parseBackup(t),true)",bk);B.e(SY,g)
    A.e("([gm,p,g])=>{const x=P.game(gm),r=x.rounds[1],s=Engine.snap(r);r.res[p].v=-2;Engine.commitEdit(x,r,s,Date.now());P.markGame(x);return P.syncGroup(P.groupById(g))}",[gm,ids[1],g])
    print(B.e(SY,g));print('A',A.e("([g,p])=>T.v(g,1,p)",[gm,ids[1]]),'B',B.e("([g,p])=>T.v(g,1,p)",[gm,ids[1]]))
def dialog_close(b):
    "Llega una partida mientras hay una ventana abierta"
    A=Phone(b,'A');ids,g=group(A);B=Phone(b,'B');join(B,A,g,1,ids);B.e("([i,g])=>T.game(i,g)",[ids,g]);B.e(SY,g)
    A.e("()=>{P.selectTab(2)}");A.p.locator('[aria-label="Añadir jugador"]').click();A.p.locator('.sheet input').fill('Fulanito');A.e("()=>P.syncQuiet(false)");A.p.wait_for_timeout(200)
    print('ventana sigue abierta:',A.p.locator('.sheet').count())
def removed(b):
    "Miembro quitado por el creador"
    A=Phone(b,'A');ids,g=group(A);B=Phone(b,'B');join(B,A,g,1,ids);A.e("async([g,u])=>{await P.removeMember(P.groupById(g),u)}",[g,B.e("g=>P.groupById(g).uid",g)])
    print('B sync:',B.e(SY,g));print('mensaje:',B.e("g=>P.syncGroup(P.groupById(g)).catch(e=>P.syncError(e))",g))
    B.reload();print('aviso al abrir:',B.p.locator('#toast').count() and B.p.locator('#toast').text_content())
def corrupt(b):
    "Datos dañados en el almacenamiento"
    A=Phone(b,'A');ids=A.e("n=>T.mk(n)",['Mich','Ana']);A.e("i=>T.game(i,null)",ids)
    A.e("()=>localStorage.setItem('poch.v1',localStorage['poch.v1'].slice(0,-20))");A.reload();print('jug',A.e("()=>P.st.players.length"),'errs',A.errs);A.e("()=>P.save()");print('contenido sobrescrito:',A.e("()=>localStorage['poch.v1'].length"),A.e("()=>Object.keys(localStorage)"))
def owner_leaves(b):
    "El creador sale del grupo"
    A=Phone(b,'A');ids,g=group(A);B=Phone(b,'B');join(B,A,g,1,ids);A.e("g=>{P.selectTab(4);P.push(P.Groups())}",g);A.p.locator('.lrow').first.click();A.p.locator('text=Salir del grupo').click();print('aviso:',A.p.locator('.dialog p').text_content())
run([restore_old,stale_review,edit_leak,edit_mid_upload,two_tabs,rename_rotate,conflict,deleted_player,same_identity,dialog_close,removed,corrupt,owner_leaves])
