# 沉木水草区素材与授权

场景复用已有 CC0 泥地、植物、树桩、岩石与 HDRI。来源和许可见 manifest.json 及 ../summer-pond/SOURCES.md。

## 电脑版 0.98.0

两图共用的 `../amazon-confluence/canopy.ktx2` 为本次用 OpenAI ImageGen 生成的热带阔叶树枝、棕榈状羽叶、藤蔓和灌木四格透明图集。仅交汇区使用的 `../amazon-confluence/timber.ktx2` 为本次生成的横向硬木纹理。两者由 Basis Universal 压缩为 1024 × 1024 的 KTX2 UASTC，含 mip 链。纹理用于实体分枝、弯折叶簇和带倒角的木板，未使用用户提供画面中的鱼或地形。

树皮、远岸草、双手和分档钓具引用 ../summer-pond/ 已有文件。运行时加载清单由 scripts/build-asset-catalog.mjs 生成，不加载旧的岛树模型。水草、环境小鱼、浮叶、树干、倒木、根系和岸边器具由项目代码建模。鱼种原图和缩略图均未参与建模。
