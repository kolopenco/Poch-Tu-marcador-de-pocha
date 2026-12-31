from t1 import *
import random
def conv(b):
    "Web: 3 móviles con acciones al azar acaban iguales"
    bad=0
    for seed in range(8):
        R=random.Random(seed);A=Phone(b,'A');ids,g=group(A);B=Phone(b,'B');join(B,A,g,1,ids);C=Phone(b,'C');join(C,A,g,2,ids);H=[A,B,C]
        for i in range(45):
            h=R.choice(H);k=R.randrange(10);n=h.e("()=>P.st.games.length")
            if k<2 or not n: h.e("([i,g])=>T.game(i,g)",[ids,g])
            elif k<6: h.e("([n,r,p,v])=>{const x=P.st.games[n],rd=x.rounds[r],s=Engine.snap(rd);rd.res[p].v=v;Engine.commitEdit(x,rd,s,1);P.markGame(x)}",[R.randrange(n),R.randrange(3),R.choice(ids),-R.randrange(1,3)])
            elif k==6 and R.randrange(3)==0: h.e("n=>{const x=P.st.games[n];P.markDeleted(x);P.st.games=P.st.games.filter(y=>y!==x);P.save()}",R.randrange(n))
            else: h.e(SY,g)
        for _ in range(4):
            for h in H: h.e(SY,g)
        s=[h.e("()=>JSON.stringify(P.st.games.map(x=>[x.id,x.rounds.map(r=>Object.keys(r.res).sort().map(p=>r.res[p].v))]).sort())") for h in H]
        if len(set(s))>1: bad+=1
        for h in H: h.ctx.close()
    print('no coinciden:',bad,'de 8')
run([conv])
