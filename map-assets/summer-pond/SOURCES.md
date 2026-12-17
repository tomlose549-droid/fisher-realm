# 素材与授权记录

## 0.97.0 奥基乔比湖钓具

本项目原创的双手、手套、握把和渔轮由 `scripts/build-lake-tackle.py` 在 Blender 5.3 后台生成，分别导出为 `tackle-medium.glb`、`tackle-high.glb`。两档使用不同的截面细分及 Draco 网格压缩。脚本会重置 Blender 场景，仅在独立的后台进程运行。竿身、导环、穿线、湿边、草、碎砾与小型环境鱼由渲染模块生成，不读取任何鱼图。环境鱼外观及动作独立设计。

解码器取自与项目一致的 three 0.186.1 包。DRACOLoader.js 仅调整 Three.js 的导入路径，沿用 vendor/LICENSE-three。vendor/addons/libs/draco/gltf/ 的 draco_wasm_wrapper.js 和 draco_decoder.wasm 来自该包的 examples/jsm/libs/draco/gltf/，Google Draco 项目采用 Apache 2.0 许可，见 vendor/addons/libs/draco/LICENSE。

## 既有素材

所有新外部模型/材质/HDRI来自Poly Haven，CC0-1.0。官方授权说明：<https://polyhaven.com/license>。制作阶段已校验原始下载的MD5；原始高精度素材保留在独立样板目录，不随正式网页分发。运行时只加载压缩/简化后的副本，不热链素材网站。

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
