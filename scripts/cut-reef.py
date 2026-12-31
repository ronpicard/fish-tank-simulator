# Cuts the reef out of public/assets/home-tank.png. Needs numpy and opencv-python.
# Writes reef.png to the current folder. Encode with: cwebp -q 88 -alpha_q 95 reef.png -o public/assets/reef-cutout.webp
import cv2,numpy as np
im=cv2.imread('public/assets/home-tank.png')[:,:,:3]
b,g,r=[im[:,:,i].astype(np.float32)/255 for i in range(3)]
# water is dark blue with almost no red; rock and coral are warm
m=((r>0.165)&(r-b*0.55>0.0)).astype(np.uint8)
m[:662,1436:]=0; m[:648,236:246]*=(r[:648,236:246]>0.3).astype(np.uint8)
m[:400]=0; m[718:]=0; m[:,:222]=0; m[:,1452:]=0; m[:,824:922]=0
poly=np.zeros_like(m)
for pts in ([(12,150),(20,118),(60,100),(170,125),(330,130),(330,180),(300,240),(600,250),(600,300),(28,300),(24,235),(48,228),(26,190),(10,178)],[(880,178),(1030,140),(1100,215),(1190,225),(1230,250),(1230,300),(860,300)]):
    cv2.fillPoly(poly,[np.array(pts)+[216,400]],1)
loose=((r>0.085)&(r-b*0.42>-0.01)).astype(np.uint8)
m|=loose&poly
m[:662,216:226]=0; m[612:690,:236]=0
k=lambda n:cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(n,n))
c=cv2.morphologyEx(m,cv2.MORPH_CLOSE,k(5))
# fill enclosed holes: dark crevices belong to the rock
n,l,st,_=cv2.connectedComponentsWithStats(1-c,connectivity=4)
for i in range(1,n):
    if st[i,4]<6000: c[l==i]=1
n,l,st,_=cv2.connectedComponentsWithStats(c)
for i in range(1,n):
    if st[i,4]<4000: c[l==i]=0
c=cv2.morphologyEx(c,cv2.MORPH_OPEN,k(3))
core=cv2.erode(c,k(3))
a=cv2.GaussianBlur(c.astype(np.float32),(0,0),1.0); a=np.clip((a-0.35)/0.5,0,1)
# replace blue-tinged edge pixels with the nearest interior colour
col=cv2.inpaint(im,((1-core)*(cv2.dilate(c,k(7)))).astype(np.uint8),3,cv2.INPAINT_TELEA)
# feather the photographed sand at the base
H,W=c.shape; yy=np.arange(H)[:,None]
a*=np.clip((712-yy)/22,0,1)
out=np.dstack([col,(a*255).astype(np.uint8)])
crop=out[400:716,216:1456]
cv2.imwrite('reef.png',crop)
