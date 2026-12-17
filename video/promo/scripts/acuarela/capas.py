# Separa una pintura en N planos por profundidad (Depth Anything V2) con relleno detrás.
import sys, numpy as np, cv2
def rellenar(rgb, a):
    # relleno push-pull: extiende los colores del plano hacia los huecos
    pyr=[(rgb*a[...,None], a)]
    while max(pyr[-1][1].shape)>1:
        c,w=pyr[-1]; pyr.append((cv2.pyrDown(c), cv2.pyrDown(w)))
    c,w=pyr[-1]; out=c/np.maximum(w,1e-4)[...,None]
    for c,w in reversed(pyr[:-1]):
        up=cv2.resize(out,(w.shape[1],w.shape[0]),interpolation=cv2.INTER_LINEAR)
        k=np.clip(w*4,0,1)[...,None]
        out=c/np.maximum(w,1e-4)[...,None]*k+up*(1-k)
    return out
def kcortes(d,n):
    v=np.sort(d.ravel()[::7]); c=np.quantile(v,(np.arange(n)+.5)/n)
    for _ in range(30):
        lab=np.argmin(abs(v[:,None]-c[None]),1); c=np.array([v[lab==i].mean() if (lab==i).any() else c[i] for i in range(n)]); c.sort()
    return (c[:-1]+c[1:])/2
img, prof, salida, n = sys.argv[1], sys.argv[2], sys.argv[3], int(sys.argv[4])
rgb=cv2.imread(img).astype(np.float32)/255; H,W=rgb.shape[:2]
d=cv2.imread(prof,-1).astype(np.float32)/65535; d=cv2.resize(d,(W,H))
cortes=kcortes(d,n); print('cortes',np.round(cortes,3))
import json; json.dump([float(c) for c in cortes],open(f'{salida}-cortes.json','w'))
bordes=[-1]+list(cortes)+[2]; suave=0.012
for i in range(n):
    lo=bordes[i]
    # alfa: todo lo que está a esta distancia o más cerca (los planos cercanos tapan lo demás)
    a=np.ones_like(d) if i==0 else np.clip((d-lo)/suave+.5,0,1)
    # quita lo que pertenece a planos más cercanos para rellenar detrás
    propio=np.clip((d-lo)/suave+.5,0,1)*(1 if i==n-1 else np.clip((bordes[i+1]-d)/suave+.5,0,1)) if i>0 else np.clip((bordes[1]-d)/suave+.5,0,1)
    fill=rellenar(rgb, cv2.erode(propio,np.ones((5,5)))) if i<n-1 else rgb
    col=rgb*propio[...,None]+fill*(1-propio[...,None])
    # alfa: su franja y todo lo más cercano (relleno), así al moverse los planos no se ve un hueco
    alfa=np.ones_like(d) if i==0 else cv2.GaussianBlur(cv2.dilate(np.clip((d-lo)/suave+.5,0,1),np.ones((7,7))),(0,0),2.0)
    rgba=np.dstack([col,alfa])
    if i==0: rgba[...,3]=1
    rgba=(np.clip(rgba,0,1)*255).astype(np.uint8)
    cv2.imwrite(f'{salida}-c{i}.webp', rgba, [cv2.IMWRITE_WEBP_QUALITY, 88])
    print(i, f'{salida}-c{i}.webp', round(float(propio.mean()),3))
