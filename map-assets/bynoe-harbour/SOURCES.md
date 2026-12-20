# Bynoe Harbour

地图光点使用[北领地地名册第 11450 号地理实体](https://www.ntlis.nt.gov.au/placenames/print_extract.jsp?id=11450)的港湾坐标。地图底图为现有插画，光点按北岸校准。场景参照用户提供的潮沟照片创作，未把照片作为运行资源。

沿用 [Poly Haven CC0](https://polyhaven.com/license) 资产，具体来源和文件路径见 manifest.json。树木、阔叶、蕨类、石块、树桩、湿泥四通道材质及 HDRI 参见 [初始湖来源](../summer-pond/SOURCES.md)，半浸沉木参见 [洞穴来源](../sac-actun/SOURCES.md)。程序生成岸坡与红树林支根，植被为视觉近似。没有另存重复大型资产。

## 0.101.0 红树林

电脑版中高档已停用 island_tree_01 的固定朝向远树，运行时按空间分批生成红树、支根、折面叶簇、近景立体小叶和林下草。沿用初始湖树皮及分档钓具。精确下载文件由 scripts/build-asset-catalog.mjs 按分组生成，旧 manifest 中保留的模型说明不表示运行时会请求该文件。

新图集由本仓库 scripts/build-bynoe-leaves.py 独立制作。Blender 5.3.1 后台建模四组带叶脉、卷边和扭转的枝叶，合计 264 片小叶、87,296 个三角形。取 Blender 网格和法线，在脚本内沿正 Z 轴正交栅格化。AO 为多个方向的局部深度遮蔽近似，透光强度按叶脉和重叠层数估计。没有实测树种厚度数据。

- sprays.ktx2 为 sRGB 颜色与透明度。
- relief.ktx2 为线性切线空间法线。
- tissue.ktx2 按 RGB 顺序存储局部 AO、粗糙度和透光系数。

从仓库根目录运行 blender --background --factory-startup --python-exit-code 1 --python scripts/build-bynoe-leaves.py。中间文件在 .qa/lake/bynoe106 下。对三张 PNG 逐张使用 Basis Universal 1.16.3 的 -ktx2 -uastc -uastc_level 2 -mipmap -y_flip 选项，颜色图指定 -srgb，另外两张用 -linear，输出至本目录后重建素材目录。

## 0.104.0 海岸树冠

拜诺港与印第安岛共用本目录的三张 1536 × 1536 图集。旧 sprays、relief、tissue 与初始湖的 boughs 不再进入这两图的下载清单。纹理是依据海岸植物形态制作的美术近似。

从仓库根目录运行 `blender --background --factory-startup --python-exit-code 1 --python scripts/build-lake-leaves.py -- --coast`。使用 Blender 5.3.1 构建四组带卷曲、叶脉和侧枝的枝叶，共 572,592 个三角形。脚本调用 foliage_bake.py 从正 Z 方向正交投影，按深度与遮挡层数近似透光和局部遮蔽。中间文件保存在 .qa/lake/coast109。下列 PNG 均用 Basis Universal 的 -ktx2 -uastc -uastc_level 2 -mipmap -y_flip 压缩，输出同名 KTX2，再运行 node scripts/build-asset-catalog.mjs。

| 文件 | 色彩空间 | 通道 |
| --- | --- | --- |
| crowns.ktx2 | -srgb | 颜色、透明度 |
| crowns-normal.ktx2 | -linear | 切线空间法线 |
| crowns-tissue.ktx2 | -linear | RGB 依次为环境遮蔽、粗糙度、透光系数 |

中高档共用同一套纹理，按距离和档位简化细枝、叶簇、实体叶片。树皮与钓具继续使用初始湖对应资源。
