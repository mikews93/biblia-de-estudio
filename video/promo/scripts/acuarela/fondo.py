"""Quita el sujeto recortado de la pintura rellenando el hueco (fondo para el 2.5D)."""
import sys, cv2, numpy as np
base, frente, salida = sys.argv[1:4]
img = cv2.imread(base)
a = cv2.imread(frente, cv2.IMREAD_UNCHANGED)[:, :, 3]
m = (a > 20).astype(np.uint8) * 255
m = cv2.dilate(m, np.ones((41, 41), np.uint8))
s = 0.5
small = cv2.resize(img, None, fx=s, fy=s, interpolation=cv2.INTER_AREA)
ms = cv2.resize(m, (small.shape[1], small.shape[0]))
fill = cv2.inpaint(small, ms, 18, cv2.INPAINT_TELEA)
fill = cv2.resize(fill, (img.shape[1], img.shape[0]), interpolation=cv2.INTER_CUBIC)
fill = cv2.GaussianBlur(fill, (0, 0), 3)
w = cv2.GaussianBlur(m, (0, 0), 8).astype(np.float32)[..., None] / 255
out = (img * (1 - w) + fill * w).astype(np.uint8)
cv2.imwrite(salida, out, [cv2.IMWRITE_JPEG_QUALITY, 88])
