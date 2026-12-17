import sys, numpy as np, onnxruntime as ort, cv2
from PIL import Image
m = ort.InferenceSession('/home/user/modelos/onnx/da2-base.onnx', providers=['CPUExecutionProvider'])
inp = m.get_inputs()[0].name
for src in sys.argv[2:]:
    im = Image.open(src).convert('RGB'); W,H = im.size
    x = np.asarray(im.resize((518, 924), Image.BICUBIC), np.float32)/255
    x = (x-[0.485,0.456,0.406])/[0.229,0.224,0.225]
    d = m.run(None, {inp: x.transpose(2,0,1)[None].astype(np.float32)})[0].squeeze()
    d = cv2.resize(d, (W,H), interpolation=cv2.INTER_CUBIC)
    d = (d-d.min())/(d.max()-d.min())
    name = src.split('/')[-1].rsplit('.',1)[0]
    cv2.imwrite(f'{sys.argv[1]}/{name}-prof.png', (d*65535).astype(np.uint16))
    print(name, d.shape)
