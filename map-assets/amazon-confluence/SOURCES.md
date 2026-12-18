# 共用素材与授权

本地图复用已上线初始湖的压缩运行素材，不重复下载或加工。manifest.json内每项记录来源、CC0许可、LOD和文件哈希，路径指向共用文件。完整授权及离线处理见 ../summer-pond/SOURCES.md。
本次新增河岸/河床/平台/根系/藤蔓/浮叶为程序建模；参考图片仅为视觉目标，不作为3D背景或运行资源。

## 电脑版 0.98.0

两图共用的 `../amazon-confluence/canopy.ktx2` 为本次用 OpenAI ImageGen 生成的热带阔叶树枝、棕榈状羽叶、藤蔓和灌木四格透明图集。仅交汇区使用的 `../amazon-confluence/timber.ktx2` 为本次生成的横向硬木纹理。两者由 Basis Universal 压缩为 1024 × 1024 的 KTX2 UASTC，含 mip 链。纹理用于实体分枝、弯折叶簇和带倒角的木板，未使用用户提供画面中的鱼或地形。

树皮、远岸草、双手和分档钓具引用 ../summer-pond/ 已有文件。运行时加载清单由 scripts/build-asset-catalog.mjs 生成，不加载旧的岛树模型。水草、环境小鱼、浮叶、树干、倒木、根系和岸边器具由项目代码建模。鱼种原图和缩略图均未参与建模。
