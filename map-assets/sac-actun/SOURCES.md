# 洞穴素材与来源

新增模型、材质均来自 Poly Haven，CC0-1.0：[官方授权](https://polyhaven.com/license)。运行时加载本仓库的压缩副本，不热链素材站。manifest.json 记录模型来源、各档面数、资源大小及 SHA-256。

| 素材 | 来源 | 处理与用途 |
|---|---|---|
| Rock Face 01 | https://polyhaven.com/a/rock_face_01 | 扫描岩面，三档3630/1209/363三角面；岸边、洞顶细节，实例化放置 |
| Rock Face 02 | https://polyhaven.com/a/rock_face_02 | 室外风化砂岩扫描，三档5318/1773/532三角面；仅作岩体表面细节，调为中性浅色，不宣称是洞穴实地扫描 |
| Dead Tree Trunk | https://polyhaven.com/a/dead_tree_trunk | 三档减面，原配置的三处水下沉木；无景物碰撞 |
| Rock 06 | https://polyhaven.com/a/rock_06 | 连续岩壁、洞顶、岸台与钟乳石；颜色、法线、粗糙度、AO四通道 |
| Gravelly Sand | https://polyhaven.com/a/gravelly_sand | 复用初始湖压缩文件，湖底砂砾 |
| Kloofendal 48d Partly Cloudy PureSky | https://polyhaven.com/a/kloofendal_48d_partly_cloudy_puresky | 复用初始湖1K HDRI；洞口透光及环境照明 |

岩体壳、厚洞顶、坍塌洞口及成簇钙华由本项目生成，为该钓位的艺术化洞穴场景，不是测绘复刻。形态参考：[IUGS Sac Actun 地质资料](https://iugs-geoheritage.org/geoheritage_sites/sac-actum-underwater-cave-system/)。其照片只供制作对照，未复制到仓库或作为运行背景。

颜色贴图约1K，法线和数据贴图约512；KTX2带mipmap，颜色/数据采用ETC1S，法线采用UASTC。模型导入沿用GLTFLoader，压缩制作采用glTF Transform与Khronos KTX-Software。Three.js、Basis解码器及其许可证沿用vendor已有文件，见map-assets/summer-pond/SOURCES.md。

原始高精度下载、离线工具和制作缓存不随网页发布。新增目录总量约3.2MiB，进入该地图且选择中/高画质后才按需读取。

## V0.82.0 树木与水下生态

- Island Tree 01：https://polyhaven.com/a/island_tree_01 ，CC0-1.0。恢复洞口下的完整扫描树，复用初始湖现有LOD0模型及压缩贴图；树冠补密仍用同一叶片网格和材质。
- Rock Moss Set 01：https://polyhaven.com/a/rock_moss_set_01 ，CC0-1.0。复用初始湖LOD1的扫描石块，按变体实例化于树根和近景湖底。
- Fern 02：https://polyhaven.com/a/fern_02 ，CC0-1.0。复用初始湖LOD1，用于岩岸和树根基部。
- 根系、树下浅滩和水下长叶草由本项目生成；不把新景物注册到碰撞判定。没有新增外部图片、AI背景或付费素材，也没有重复复制上述共用模型文件。

PR #73追加的沼泽古树造型仍基于上述Island Tree扫描作放大、基部加宽、叶冠补密和气根/苔藓的艺术化改造，不宣称获得了新的红树林或落羽杉扫描。日光束为本项目生成的局部3D散射表现，没有新增图片、模型下载或贴图。

## 0.99.0 榕树和浅滩

- 中高档沿原树锚点生成榕树。树皮复用 map-assets/summer-pond/bark.ktx2，叶簇复用 map-assets/amazon-confluence/canopy.ktx2。纹理来源沿用两图的 SOURCES.md。树形、支柱根、气根和枝条布置见 rendering/cenote/life.js。旧版 Island Tree 01 与漂木 dead_tree_trunk 的记录仅作历史说明，两者均已从本图的分档加载清单移除。
- 浅滩细石、环境小鱼几何和摆尾均为本地生成。小鱼不使用钓获图片、缩略图或用户画质参考中的鱼。第一人称双手与钓具使用 map-assets/summer-pond 下已有的分档压缩模型。

## 0.104.0 榕树叶簇

洞穴中高档沿用原树干、气根与天窗约束，叶簇改用 [热带阔叶图集](../amazon-confluence/SOURCES.md) 的 crowns、crowns-normal 与 crowns-tissue 三张 KTX2，停止请求 canopy.ktx2。叶片与枝条应用同一个洞口收拢函数，变形后再计算法线。树形和生境仍由洞穴单独生成。
