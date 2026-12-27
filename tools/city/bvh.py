"""Read a BVH motion capture file and work out where every joint is."""
import numpy as np
def parse(p):
    t=open(p).read().split('MOTION');names=[];par=[];off=[];chan=[];st=[];cur=None
    for l in t[0].splitlines():
        w=l.split()
        if not w: continue
        if w[0] in('ROOT','JOINT'): names.append(w[1]);par.append(st[-1] if st else -1);chan.append([]);off.append(None);cur=len(names)-1
        elif w[0]=='End': names.append('end');par.append(st[-1]);chan.append([]);off.append(None);cur=len(names)-1
        elif w[0]=='{': st.append(cur)
        elif w[0]=='}': st.pop()
        elif w[0]=='OFFSET': off[cur]=[float(x) for x in w[1:4]]
        elif w[0]=='CHANNELS': chan[cur]=w[2:]
    L=t[1].strip().splitlines();n=int(L[0].split()[1]);ft=float(L[1].split()[2]);M=np.array([[float(x) for x in r.split()] for r in L[2:2+n]])
    return names,par,np.array(off),chan,ft,M
def R(ax,a):
    a=np.radians(a);c,s=np.cos(a),np.sin(a);m=np.zeros((len(a),3,3));i='XYZ'.index(ax);j,k=(i+1)%3,(i+2)%3
    m[:,i,i]=1;m[:,j,j]=c;m[:,k,k]=c;m[:,j,k]=-s;m[:,k,j]=s;return m
def solve(p,step=1):
    names,par,off,chan,ft,M=parse(p);M=np.vstack([M[:1],M[1::step]]);n=len(M);W=[];P=[];c=0
    for i in range(len(names)):
        r=np.tile(np.eye(3),(n,1,1));t=np.tile(off[i],(n,1))
        for ch in chan[i]:
            if 'position' in ch: t[:,'XYZ'.index(ch[0])]=M[:,c]+off[i]['XYZ'.index(ch[0])]
            else: r=r@R(ch[0],M[:,c])
            c+=1
        if par[i]<0: W.append(r);P.append(t)
        else: W.append(W[par[i]]@r);P.append(P[par[i]]+np.einsum('nij,nj->ni',W[par[i]],t))
    return names,par,off,ft*step,np.stack(W,1),np.stack(P,1)
