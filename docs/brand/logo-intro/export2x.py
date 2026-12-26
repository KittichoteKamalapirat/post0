import json,numpy as np
D=json.load(open('pts.json')); W,H,fps=D['w'],D['h'],D['fps']*2; F=D['frames']; N=len(F)
def r(x): return round(float(x),1)
def svgpath(fr):
    s=[]
    for c in fr:
        p=np.array(c); n=len(p); t=[(p[(i+1)%n]-p[i-1])/6 for i in range(n)]
        seg=[f"M{p[0][0]:.0f} {p[0][1]:.0f}"]
        for i in range(n):
            j=(i+1)%n; c1=p[i]+t[i]; c2=p[j]-t[j]
            seg.append(f"C{c1[0]:.0f} {c1[1]:.0f} {c2[0]:.0f} {c2[1]:.0f} {p[j][0]:.0f} {p[j][1]:.0f}")
        s.append("".join(seg)+"Z")
    return "".join(s) or "M0 0Z"
paths=[svgpath(fr) for fr in F]; dur=N/fps
for name,rep in (('post0-intro-2x.svg','1'),('post0-intro-2x-loop.svg','indefinite')):
    open(name,'w').write(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" width="{W}" height="{H}"><path fill="#000" fill-rule="evenodd" d="{paths[0]}"><animate attributeName="d" dur="{dur:.3f}s" calcMode="discrete" repeatCount="{rep}" fill="freeze" values="{";".join(paths)}"/></path></svg>')
layers=[]
for i,fr in enumerate(F):
    shapes=[]
    for c in fr:
        p=np.array(c); n=len(p); t=[(p[(k+1)%n]-p[k-1])/6 for k in range(n)]
        shapes.append({"ty":"sh","ks":{"a":0,"k":{"c":True,"v":[[r(x),r(y)] for x,y in p],"o":[[r(a),r(b)] for a,b in t],"i":[[r(-a),r(-b)] for a,b in t]}}})
    shapes.append({"ty":"fl","c":{"a":0,"k":[0,0,0,1]},"o":{"a":0,"k":100},"r":2})
    layers.append({"ddd":0,"ind":i+1,"ty":4,"nm":f"frame {i}","sr":1,"ks":{"o":{"a":0,"k":100},"r":{"a":0,"k":0},"p":{"a":0,"k":[0,0,0]},"a":{"a":0,"k":[0,0,0]},"s":{"a":0,"k":[100,100,100]}},"ao":0,"shapes":[{"ty":"gr","it":shapes+[{"ty":"tr","p":{"a":0,"k":[0,0]},"a":{"a":0,"k":[0,0]},"s":{"a":0,"k":[100,100]},"r":{"a":0,"k":0},"o":{"a":0,"k":100}}]}],"ip":i,"op":i+1,"st":0,"bm":0})
json.dump({"v":"5.7.4","fr":fps,"ip":0,"op":N,"w":W,"h":H,"nm":"Post0 intro","ddd":0,"assets":[],"layers":layers[::-1]},open('post0-intro-2x.json','w'),separators=(',',':'))
print(N,dur)
