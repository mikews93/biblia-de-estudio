# Recorta objetos con SAM 2.1 (cajas dadas) y los quita de la pintura para animarlos aparte.
# uso: objetos.py imagen.jpg objetos.json salida_prefijo
import sys, json, numpy as np, onnxruntime as ort, cv2
D='/home/user/modelos/sam2/'
enc=ort.InferenceSession(D+'vision_encoder.onnx'); dec=ort.InferenceSession(D+'prompt_encoder_mask_decoder.onnx')
img_p, obj_p, pre = sys.argv[1:4]
im=cv2.imread(img_p); H,W=im.shape[:2]
x=cv2.cvtColor(cv2.resize(im,(1024,1024),interpolation=cv2.INTER_LINEAR),cv2.COLOR_BGR2RGB).astype(np.float32)/255
x=((x-[0.485,0.456,0.406])/[0.229,0.224,0.225]).transpose(2,0,1)[None].astype(np.float32)
e0,e1,e2=enc.run(None,{'pixel_values':x})
objs=json.load(open(obj_p)); quitar=np.zeros((H,W),np.uint8); out=[]
for o in objs:
    x0,y0,x1,y1=o['caja']; box=np.array([[[x0*1024/W,y0*1024/H,x1*1024/W,y1*1024/H]]],np.float32)
    feeds={'input_boxes':box,'image_embeddings.0':e0,'image_embeddings.1':e1,'image_embeddings.2':e2,
           'input_points':np.zeros((1,1,0,2),np.float32),'input_labels':np.zeros((1,1,0),np.int64)}
    iou,m,_=dec.run(None,feeds)
    k=int(np.argmax(iou[0,0])); lm=m[0,0,k]
    mk=cv2.resize(lm,(W,H),interpolation=cv2.INTER_LINEAR)
    mk=(mk>0).astype(np.uint8)
    # solo dentro de la caja (con margen) y el trozo más grande
    caja=np.zeros_like(mk); caja[max(0,y0-20):y1+20,max(0,x0-20):x1+20]=1; mk*=caja
    n,lab,st,_=cv2.connectedComponentsWithStats(mk)
    if n>1:
        keep=[i for i in range(1,n) if st[i,4]>0.08*st[1:,4].max()]; mk=np.isin(lab,keep).astype(np.uint8)
    # el recorte lleva un margen de su propio fondo: al moverse no se ve la costura del relleno
    a=cv2.GaussianBlur(cv2.dilate(mk,np.ones((11,11),np.uint8)).astype(np.float32),(0,0),2.5)
    ys,xs=np.where(mk); bx0,by0,bx1,by1=max(0,xs.min()-16),max(0,ys.min()-16),min(W,xs.max()+17),min(H,ys.max()+17)
    rgba=np.dstack([im,(a*255).astype(np.uint8)])[by0:by1,bx0:bx1]
    f=f"{pre}-{o['id']}.webp"; cv2.imwrite(f,rgba,[cv2.IMWRITE_WEBP_QUALITY,90])
    if o['anim'] in ('mecer','pendulo','papel','tela','rodar','pasto'):
        quitar|=cv2.dilate(mk,np.ones((9,9),np.uint8))
    cv2.imwrite(f"{pre}-{o['id']}-mask.png",mk*255)
    out.append({**o,'archivo':f.split('/')[-1],'x':int(bx0),'y':int(by0),'w':int(bx1-bx0),'h':int(by1-by0),'iou':round(float(iou[0,0,k]),3)})
    print(o['id'], out[-1]['iou'], int(mk.sum()))
# pintura sin los objetos (relleno) para que al moverse no dejen copia
small=cv2.resize(im,(W//2,H//2)); qm=cv2.resize(quitar,(W//2,H//2),interpolation=cv2.INTER_NEAREST)
fill=cv2.inpaint(small,qm,9,cv2.INPAINT_TELEA); fill=cv2.resize(fill,(W,H),interpolation=cv2.INTER_CUBIC)
q=cv2.GaussianBlur(quitar.astype(np.float32),(0,0),2)[...,None]
cv2.imwrite(f'{pre}-base.jpg',(im*(1-q)+fill*q).astype(np.uint8),[cv2.IMWRITE_JPEG_QUALITY,93])
cv2.imwrite(f'{pre}-quitar.png',quitar*255)
json.dump(out,open(f'{pre}-objetos.json','w'),ensure_ascii=False,indent=1)
