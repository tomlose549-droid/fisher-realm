# 河道交汇区写实显示接入

0.98.0 双图升级见[改造方案](amazon-pair-visual-plan.md)和[实机验收记录](amazon-pair-acceptance.md)。以下保留 0.80.0 的历史记录。

电脑版0.80.0，基于用户已确认的独立样板。低档保留原场景；中高档通过共享rendering/scene.js及rendering/amazon/中的视觉配置构建。沉木区、洞穴和手机版未改造；初始湖使用原默认视觉参数。

地图水位、钓位、初始视角、平台陆地范围和河道/203米大水域仍来自原地图配置。植被与漂木不注册碰撞。河岸显示高度在原riverBank处精确经过水位，水内外符号一致。浮叶保留，地面植被落在显示地形上。

GPU资源仅归当前视图持有，沿用同一renderer/camera/MapSession/Fishing；画质准备暂停GameTime，保留三竿、拉鱼及抄网状态。失败可回低档，世界地图不保留3D地图。初始化失败回退判断改为根据地图是否声明loadRealistic，不写死初始湖。

素材清单位于map-assets/amazon-confluence/manifest.json。模型与KTX2引用已上线map-assets/summer-pond中的共同文件，不重复提交大型素材；每个文件仍经assetUrl统一版本。来源授权见同目录SOURCES.md。

验收命令：
- npm test
- REALISTIC_MAP_ID=amazon-confluence node tests/browser/realistic-lake.cjs（三竿、收线、物品耐久、网内挣扎及切档保留）
- REALISTIC_MAP_ID=amazon-confluence node tests/browser/realistic-performance.cjs（1080p，预热10秒+每档60秒）
- 原地图：node tests/browser/realistic-lake.cjs；多图释放：node tests/browser/all-map-quality.cjs

独立样板只读预览不代替上述真实游戏回归。50/100为帧率上限，硬件不足不保证达到。帧间隔含浏览器限帧调度，CPU提交时间不冒充GPU时间，绘制数包含反射/折射/阴影。

## 接入性能实测

Windows Chrome无头 / Intel UHD620 / 1920×1080，本地HTTP、25帧上限、自动调节，每档预热10秒再测60秒：中档平均24.55帧（末段分辨率95%），高档平均24.31帧（末段90%）。末段统计帧间隔P95均约50.1ms、无近10秒长任务。约25帧可用，但严格50ms门槛与偶发长帧仍不能保证；用户在知悉独立样板限制后明确要求合并，不将此记录描述为严格性能验收全部通过。50/100是上限。

实际游戏三竿等待、拉鱼、待抄网、网内挣扎均在低中高切换后保留计时和状态；亮片、选中竿物品耐久、抄网成败及管理员次数的回归通过。
