# 共用素材与授权

## 电脑版 0.103.0 雨林枝叶

两张亚马逊地图中高档共用本目录的三张 2048 × 2048 图集。热带阔叶、复叶、攀缘叶与林下植物由项目在 Blender 5.3.1 建模，离线高模共 543,792 个三角形。树干、支根、棕榈羽叶和近处单叶由各地图的显示代码生成。旧的 canopy.ktx2 仍供洞穴使用。

在仓库根目录执行 `blender --background --factory-startup --python-exit-code 1 --python scripts/build-lake-leaves.py -- --amazon`。网格与正交烘焙的 PNG 写入 `.qa/lake/rain108/`。使用 Basis Universal 1.16.3 以 `-ktx2 -uastc -uastc_level 2 -mipmap -y_flip` 压缩，输出至本目录并运行 `node scripts/build-asset-catalog.mjs`。

| 纹理 | 编码 | 内容 |
| --- | --- | --- |
| crowns.ktx2 | sRGB | 叶色、透明遮罩 |
| crowns-normal.ktx2 | 线性 | 枝条、叶脉和卷曲表面的切线空间法线 |
| crowns-tissue.ktx2 | 线性 | 红通道为投影深度估算的局部遮蔽，绿通道为粗糙度，蓝通道为按叶脉与层数估算的透光系数 |

本地图复用已上线初始湖的压缩运行素材，不重复下载或加工。manifest.json内每项记录来源、CC0许可、LOD和文件哈希，路径指向共用文件。完整授权及离线处理见 ../summer-pond/SOURCES.md。
本次新增河岸/河床/平台/根系/藤蔓/浮叶为程序建模；参考图片仅为视觉目标，不作为3D背景或运行资源。

## 电脑版 0.98.0

两图共用的 `../amazon-confluence/canopy.ktx2` 为本次用 OpenAI ImageGen 生成的热带阔叶树枝、棕榈状羽叶、藤蔓和灌木四格透明图集。仅交汇区使用的 `../amazon-confluence/timber.ktx2` 为本次生成的横向硬木纹理。两者由 Basis Universal 压缩为 1024 × 1024 的 KTX2 UASTC，含 mip 链。纹理用于实体分枝、弯折叶簇和带倒角的木板，未使用用户提供画面中的鱼或地形。

树皮、远岸草、双手和分档钓具引用 ../summer-pond/ 已有文件。运行时加载清单由 scripts/build-asset-catalog.mjs 生成，不加载旧的岛树模型。水草、环境小鱼、浮叶、树干、倒木、根系和岸边器具由项目代码建模。鱼种原图和缩略图均未参与建模。
