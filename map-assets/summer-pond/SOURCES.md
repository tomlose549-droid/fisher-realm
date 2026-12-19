# 素材与授权记录

## 0.102.0 初始湖树冠

四组枝叶为项目自制。Blender 5.3.1 运行 `scripts/build-lake-leaves.py`，生成阔叶、落羽杉、柳树和灌木的枝条与叶片，合计 642,992 个三角形。源网格与中间图集位于本机 `.qa/lake/crown107/`。离线投影步骤与拜诺港共用 `scripts/foliage_bake.py`，运行时各自使用独立图集。旧的 boughs.ktx2 仍供印第安岛使用。

从仓库根目录运行 `blender --background --factory-startup --python-exit-code 1 --python scripts/build-lake-leaves.py`。对三张 2048 × 2048 PNG 使用 Basis Universal 1.16.3 的 `-ktx2 -uastc -uastc_level 2 -mipmap -y_flip`，压缩到本目录后运行 `node scripts/build-asset-catalog.mjs`。

| 文件 | 色彩空间 | 用途 |
| --- | --- | --- |
| crowns.ktx2 | sRGB | 叶色与透明遮罩 |
| crowns-normal.ktx2 | 线性 | 叶脉、卷曲和枝条的切线空间法线 |
| crowns-tissue.ktx2 | 线性 | 红通道为局部遮蔽，绿通道为粗糙度，蓝通道为透光系数 |

局部遮蔽由高模投影深度近似计算，透光系数依据叶肉、主脉和叠叶层数估计。运行时树冠内部的明暗另由顶点色控制。

## 0.97.3 湖岸草地

采用 Amal Kumar 的 [Sparse Grass](https://polyhaven.com/a/sparse_grass)，由 Poly Haven 按 CC0-1.0 发布。使用 2 米见方的原始比例，按地形和草丛分布与砂砾材质混合。按 [文件清单](https://api.polyhaven.com/files/sparse_grass) 核对源 JPG 的 MD5 后，使用 Basis Universal 1.16.3 生成带完整 mip 链的 KTX2。只有本湖中高档请求以下文件。

| textures/ 文件 | 原文件 MD5 | 编码 |
| --- | --- | --- |
| sparse_grass_diff_2k.ktx2 | b181e9c61bae87c1bb9b14eecd767d65 | sRGB，ETC1S，质量 220 |
| sparse_grass_nor_gl_1k.ktx2 | 3307e6ce47413c6b4e85885d4b8ae932 | 线性，UASTC 2，RDO 1.6 |
| sparse_grass_arm_1k.ktx2 | e14c82e03d13fb472315d74a28196c89 | 线性，ETC1S，质量 220，使用遮蔽与粗糙度通道 |

## 0.97.0 林岸重制

以下三张纹理由内置 imagegen 创建。它们是美术素材，不属于下方的 Poly Haven 扫描资产。Basis Universal 1.16.3 以 KTX2 UASTC level 2 和完整 mip 链压缩。游戏只读取压缩版。本图现在使用立体树干、分叉与多方向的弯曲枝叶，旧 Island Tree 和 Anthurium 仅保留给共用素材库，未列入该湖两档下载清单。

| 文件 | 分辨率 | 用途 |
| --- | --- | --- |
| boughs.ktx2 | 1024 × 1024 | 四格透明枝叶，枝梗与分枝相接，按树形选择纹理 |
| bark.ktx2 | 1024 × 1024 | 树干、枝条和根系的颜色及凹凸 |
| sedge.ktx2 | 1024 × 640 | 岸草与林下草丛，透明边缘 |

<details>
<summary>制作提示词原文</summary>

**boughs.ktx2**

A single square game texture atlas for constructing photoreal 3D trees. Full transparent alpha, 2 by 2 grid of FOUR separate real photographic cutouts of leafy branch clusters from mature subtropical lakefront trees, one cluster centered in each quadrant. NO full trees or trunk. Each is the dense spreading irregular foliage at the end of a bough, seen side on, ~3 meters wide. Asymmetrical, organic spreading silhouettes made of hundreds of detailed individually discernible small leaves, a few gaps between sprays, rich forest green with muted yellow olive new growth at tips, deep cool green interior shadow. Soft daylight from above, lifelike contrast, high fidelity botanical photography, crisp detail, no motion blur. Top left a broad dense rounded Southern live oak bough. Top right an irregular upswept cloud of fine feathery bald cypress foliage. Lower left a broad wispy willow branch with hanging sprays. Lower right a lighter dense arching cluster of small wax myrtle leaves. Each cluster is attached to its own short natural branching stem starting near lower center of its quadrant, foliage fills almost the whole quadrant. Small transparent margin on all four sides of each cluster. No elements touching each other, no crop, no borders, no frames, no text, no ground shadows, no background, absolutely no white outline or matte.

**bark.ktx2**

One square 1:1 seamless photogrammetric game material base color map of mature bald cypress tree bark in a humid Florida wetland. Frame filled completely with natural bark, straight vertical orientation, deeply furrowed meandering thin long flaking fibrous irregular vertical strips rain-weathered warm grayish brown, dark umber cracks, soft isolated patches of pale sage-gray lichen, sparse muted olive moss, varied coarse and fine micrograin. Close-up surface 1.2 meters by 1.2 meters. Real highly detailed neutral diffuse scan, shadowless even lighting, symmetric exposure edge to edge, seamless tile texture on all axes. Flat orthographic frontal surface, no visible trunk outline, no branches, no other objects, no margins, no writing or watermark, no vignette.

**sedge.ktx2**

Create one single photorealistic cutout of a small clump of Florida wetland lake shore plants, isolated on true transparent alpha with empty margin all around, for a game grass texture. Natural soft diffused sunlight. Low dense wild tufts of arching narrow mostly green sedge leaves, some drooping dry straw remnants underneath and four fine, slightly taller curving stems with airy delicate buff grass seedheads. Individual grass blades sharply detailed, a few windblown to the right. Cool olive, sage, rich deep forest green shadows at bottom and slightly golden tips. Wide and low natural spreading shape, slightly asymmetric, 80 cm wide, 50 cm tall. Side-on view, nearly at eye level with grass. Entire plant including narrow root base in frame, crisp silhouette, no ground, no soil, no water, no shadows cast onto background, no sky, no flowers, no text. Only ONE clump, real botanical photograph.

</details>

## 0.97.0 奥基乔比湖钓具

本项目原创的双手、手套、握把和渔轮由 `scripts/build-lake-tackle.py` 在 Blender 5.3 后台生成，分别导出为 `tackle-medium.glb`、`tackle-high.glb`。两档使用不同的截面细分及 Draco 网格压缩。脚本会重置 Blender 场景，仅在独立的后台进程运行。竿身、导环、穿线、湿边、草、碎砾与小型环境鱼由渲染模块生成，不读取任何鱼图。环境鱼外观及动作独立设计。

解码器取自与项目一致的 three 0.186.1 包。DRACOLoader.js 仅调整 Three.js 的导入路径，沿用 vendor/LICENSE-three。vendor/addons/libs/draco/gltf/ 的 draco_wasm_wrapper.js 和 draco_decoder.wasm 来自该包的 examples/jsm/libs/draco/gltf/，Google Draco 项目采用 Apache 2.0 许可，见 vendor/addons/libs/draco/LICENSE。

## 既有素材

下表既有外部模型/材质/HDRI来自Poly Haven，CC0-1.0。官方授权说明：<https://polyhaven.com/license>。制作阶段已校验原始下载的MD5；原始高精度素材保留在独立样板目录，不随正式网页分发。运行时只加载压缩/简化后的副本，不热链素材网站。

| 素材 | 来源 | 用途与处理 |
|---|---|---|
| Rock Moss Set 01 | https://polyhaven.com/a/rock_moss_set_01 | 六种石块分别选择；三档减面、1K颜色/512法线与数据贴图 |
| Fern 02 | https://polyhaven.com/a/fern_02 | 四株蕨类变体逐株落地，避免将素材整排摆入地图 |
| Anthurium Botany 01 | https://polyhaven.com/a/anthurium_botany_01 | 六株阔叶植物变体逐株落地，PBR、合批及根部固定的微风 |
| Tree Stump 01 | https://polyhaven.com/a/tree_stump_01 | 木桩、树根与岸边枯木，纯视觉，无碰撞 |
| Island Tree 01 | https://polyhaven.com/a/island_tree_01 | 近景立体树；远景由同一模型烘焙为透明多角度树冠（只绘制朝向固定钓位的一面），非外部AI背景 |
| Gravelly Sand | https://polyhaven.com/a/gravelly_sand | 湖底与岸边砂砾，颜色/法线/粗糙度/AO |
| Brown Mud 02 | https://polyhaven.com/a/brown_mud_02 | 已准备的湿土材质，当前场景未使用，不在首次进入时加载 |
| Kloofendal 48d Partly Cloudy PureSky | https://polyhaven.com/a/kloofendal_48d_partly_cloudy_puresky | 1K HDRI天空与环境照明 |

参考图片由用户提供，仅供本地对照，不属于上述CC0素材，未转为场景背景。

Three.js及附加加载器固定为0.186.1，MIT授权，见项目根目录`vendor/LICENSE-three`与`vendor/LICENSE`。Basis Universal运行时解码器随该版本Three.js原样复制，说明见项目根目录`vendor/addons/libs/basis/README.md`。

Basis Universal单独采用Apache-2.0授权，完整文本随解码器置于项目根目录`vendor/addons/libs/basis/LICENSE`；来自其官方仓库的LICENSE文件。

离线压缩采用Khronos KTX-Software 4.4.2：<https://github.com/KhronosGroup/KTX-Software/releases/tag/v4.4.2>。便携工具只供本机制作，不作为网页下载内容。

本次在电脑版0.76.1基础上接入已确认的独立湖岸样板；运行素材位于本目录，原地图场景代码保留供低档使用。原参考图、离线工具和制作缓存不在网页资源内。
