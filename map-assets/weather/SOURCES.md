# 晚霞天空 v2

- 文件：`dusk-sky-v2.jpg`，1774×887，2:1 等距柱状天空全景，155819字节。
- 来源：2026-12-03 使用内置 `image_gen` 图像生成工具，为本项目新生成；不含第三方摄影素材。
- 网页素材准备：原始PNG保留在本机生成目录和项目`.qa/dusk-sky-v2-original.png`；使用Windows图像编码器转为90质量JPEG，未改变构图/比例。网页只加载轻量JPEG。
- 使用方式：仅抽到傍晚时通过统一`assetUrl`加载；同一图用于天空与PMREM环境反射。没有内嵌地形、水面、植被或UI。
- 低/中/高档按512/1024/2048宽度创建天空纹理；解码位图和GPU资源随当前视图释放。加载失败保留程序天空，取消加载不保留位图。

## 生成提示词（原文）

Use case: photorealistic-natural. Asset type: production-ready 360 degree equirectangular SKY-ONLY environment panorama for a realistic lightweight 3D fishing game. Create a new beautiful sunset sky background, exact wide 2:1 equirectangular composition preferably 2048 x 1024. The horizon is exactly the horizontal center line at 50% image height. A clearly visible soft warm golden sun is centered at 25% image width and 46% image height, small realistic apparent size, surrounded by luminous apricot and pale gold cloud edges. Upper hemisphere has richly layered natural cloud formations: cool twilight blue and lavender at the zenith, mauve/violet cloud undersides, saturated but tasteful rose pink and coral middle cloud streaks, peach and amber near the horizon. A striking dimensional evening sky with airy detail, calm and elegant, not a flat orange wash, not oversaturated neon. Keep cloud details especially visible from 10 to 35 degrees above the horizon, as a seated fisherman looks forward. LOWER HALF below the central horizon must contain only smooth softly muted blue grey and warm grey atmospheric color fading toward a neutral dark blue grey nadir, no objects. This image contains ONLY SKY AND ATMOSPHERE: no water, reflections, landscapes, mountains, trees, buildings, people, text, borders or watermark. The left and right edges must join seamlessly for a full 360 degree wrap. Naturalistic light suitable for PBR environment illumination; preserve highlights in the cloud edges, avoid crushed blacks. Do not add any game UI.
