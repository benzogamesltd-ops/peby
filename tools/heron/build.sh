#!/bin/bash
# Знак биржи: 3D-модель медали (цапля, на обороте Погоня) и все картинки из неё. Полный прогон занимает около 40 минут на двух ядрах.
# Нужны: python3, pip install bpy numpy scipy scikit-image pillow
set -e
cd "$(dirname "$0")"; mkdir -p out/spin out/big; P=${PYTHON:-python3}
$P pahonia.py .012
$P bust.py .013 icon                                                                                  # цапля для квадратных значков
$P scene.py npz=out/icon.npz plate=flat w=1024 spp=110 span=5.55 cx=.38 cz=-.12 oc=.6 out=out/icon_any.png
$P scene.py npz=out/icon.npz plate=flat w=768 spp=100 span=7.3 cx=.36 cz=-.20 oc=.6 out=out/icon_mask.png
$P scene.py npz=out/icon.npz plate=flat noref=1 w=1200 asp=.525 spp=90 span=11.4 cx=3.25 cz=-.30 oc=.45 out=out/og_bg.png
$P bust.py .012                                                                                       # цапля на медали
$P scene.py back=1 ang=-16 w=1100 asp=.726 spp=130 cx=0 cz=0 span=6.2 out=out/medal.png
$P scene.py back=1 nobird=1 ang=180 elev=0 w=640 spp=110 cx=0 cz=0 span=4.40 out=out/pahonia.png
$P bust.py .02
$P scene.py back=1 ang=-16 spin=36 w=264 asp=.726 spp=56 cx=0 cz=0 span=6.2 out=out/spin/f.png         # оборот для шапки
$P scene.py back=1 ang=-16 spin=36 even=1 w=528 asp=.726 spp=44 cx=0 cz=0 span=6.2 out=out/big/f.png    # равномерные кадры для большой медали
$P export.py ../..
