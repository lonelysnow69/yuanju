# 七重琉璃玲珑宝塔

`celestial_pagoda.blend` 为可编辑的 Blender 5.3 场景，包含完整几何、程序化材质、Cycles 灯光、合成光晕及四个检查相机。没有外部纹理依赖。

- 七层八面塔身，超过 150 万顶点；完整模型统计见 `validation.json`。
- 第二版调整：最上层与最下层屋顶宽度比约 0.671，门厅高度为普通楼层的 1.2 倍。
- 每层包含独立瓦垄、飞檐卷草、斗拱、八角悬铃与玉石风铎。
- 四向内嵌藏书窗、薄层青玉玻璃及青色灵光，与四向盘龙、云纹和枝叶金色浮雕交替布置。
- 卷檐为独立封闭实体，沿逐渐收紧的螺旋内卷；替换了初版的圆管圆环。
- 金属增加细微锤纹与柔和反射，玉石降低金属感；光轨包含亮芯、细丝、粒子和透明辉光包络。
- 玉石底座、莲花塔冠、宝珠、火焰形塔刹和三维金色螺旋光轨。
- 集合按楼层、屋顶、特效和灯光分类，可分别隐藏或编辑。
- 时间轴第 1–144 帧为旋转展示，第 145 帧回到一周，24 fps。可直接拖动时间轴或中键环绕查看。
- 默认相机为低角度正面；另有背面、侧面和俯视相机。F12 可渲染当前相机。

本模型根据单张参考图重建。不可见的背面和侧面使用同一套建筑语言补齐；浮雕、卷草、光轨及比例属于风格化近似，并非逐像素或考据级复刻。不同观察角度的透视和光照自然会变化。

## 文件

- `renders/hero.png`：1000 × 1500 正面渲染。
- `renders/rear.png`、`side.png`、`elevated.png`：650 × 975 多角度检查渲染。
- `build_pagoda.py`：可重复生成场景的建模脚本，固定随机种子。
- `verify_pagoda.py`：针对交付场景的结构、材质及依赖测试。
- `validation.json`：82 项检查结果与模型统计，包含逐层收分比例、门厅高度、塔顶封口和卷檐封闭性测试。

## 重建与验证

在 PowerShell 中运行（按本机安装路径调整）：

```powershell
& 'D:\Blender\blender.exe' --background --factory-startup --python-exit-code 1 --python '.\pagoda\build_pagoda.py' -- --render
& 'D:\Blender\blender.exe' --background '.\pagoda\celestial_pagoda.blend' --python-exit-code 1 --python '.\pagoda\verify_pagoda.py' -- --render
```

生成脚本会替换同目录中的交付模型和主渲染，请先保留自行编辑的版本。
