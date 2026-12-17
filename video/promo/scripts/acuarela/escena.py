# Une objetos y planos: a cada objeto le asigna el plano de su profundidad. uso: escena.py prof.png prefijo_obj prefijo_capas salida.json
import sys,json,cv2,numpy as np
prof,po,pc,sal=sys.argv[1:5]
d=cv2.imread(prof,-1).astype(np.float32)/65535; cortes=json.load(open(pc+'-cortes.json'))
objs=json.load(open(po+'-objetos.json'))
for o in objs:
    m=cv2.imread(f"{po}-{o['id']}-mask.png",0)>0
    md=float(np.percentile(cv2.resize(d,(m.shape[1],m.shape[0]))[m],98))
    o['capa']=int(np.searchsorted(cortes,md)); o['prof']=round(md,3)
    for k in ('caja','iou'): o.pop(k,None)
json.dump(objs,open(sal,'w'),ensure_ascii=False,indent=1); print([(o['id'],o['capa']) for o in objs])
