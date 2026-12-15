# 邯郸校区地图

按本部、北区、东区、邯郸路以南、南区五个浏览分区组织。运行时有 383 个地点，其中 347 个有可选轮廓，包括 319 个建筑或楼群、28 个场地。另有 30 条可查道路及通道和 160 段支路。道路仅供辨识地物，出入口以当日校方通知为准。

## 校核与取舍

- [复旦大学基本建设处 2026 年 6 月 5 日校图](https://jijian.fudan.edu.cn/_t315/ef/9d/c6542a782237/page.htm)的[原始文件](https://jijian.fudan.edu.cn/_upload/article/files/fe/35/4d25a53c4f5f8ee3b69b2323cfac/ee3b1540-cab8-4aa3-9f4a-2b21275b323d.pdf)含一张 7680 × 5904 栅格图。通过 72 个地物参照点与现有底图配准，稳健仿射拟合保留 66 个点，全体参照点的距离残差中位数为 4.56 个图面单位。该数值衡量两张图的对齐程度，不能解读成实际定位误差。
- 建筑、道路、水系、周边街区以 [Geofabrik 上海提取](https://download.geofabrik.de/asia/china/shanghai.html) 2026 年 12 月 9 日数据为基础，© [OpenStreetMap contributors](https://www.openstreetmap.org/copyright)，ODbL 1.0。每度经度对应 103000 个图面单位，每度纬度对应 120000 个单位，北朝上。参考经纬度 (121.4996, 31.3006) 对应 (852, 426)。
- 优先保留能与原建筑对应的轮廓，补绘 68 个未覆盖的建筑轮廓，消除光华楼重复楼体。绿地、铺装、草坪和水岸依据校图形状与位置绘制。林木为按绿地与路边分布绘制的示意树冠，运动场地分线和地面颜色经过概化。参照[复旦大学发布的四校区航拍](https://m.thepaper.cn/baijiahao_7152818)检查光华楼、光草与光阶、二三教庭院和望道园的空间关系，参照[运动场地介绍](https://news.fudan.edu.cn/2025/1214/c5a147751/page.htm)细分球场、跑道。
- 光华楼将双塔、连体部分、裙房、辅楼、冠部与台阶分开绘制。东、西主楼和东、西辅楼可分别选择。理科图书馆与教学楼保留庭院。楼层不详时按建筑用途给出示意高度，窗格、女儿墙及屋面细部采用统一画法。斜俯视是离线渲染的固定视角，不能用来测量高度。
- 参照[复旦源启幕资料](https://news.fudan.edu.cn/2025/0519/c31a145424/page.htm)保留相辉堂草坪、奕住堂和博物馆三处历史建筑，支持新旧名称检索。根据[玖园史料](https://news.fudan.edu.cn/2021/0716/c974a109714/page.htm)与校图定位旧居。校门、楼名和院系以最新校方指示为准。用于配准的原图和航拍照片没有随插件分发。

## 1.6.0 补充校核

- 以[保卫处新生报到通知](https://baoweichu.fudan.edu.cn/09/2e/c6707a788782/page.htm)、[校门名录](https://baoweichu.fudan.edu.cn/ad/fb/c6707a437755/page.htm)、[国权路600号门说明](https://baoweichu.fudan.edu.cn/3c/b5/c6703a474293/page.htm)、[南区交通图](https://xxgk.fudan.edu.cn/bc/ed/c7947a179437/page.htm)与最新校图核对 26 处入口标记。南区正门位于国权路、政肃路口，政修路停车场和国权后路另外标注。正大体育馆东门与体育馆楼体分开选择。
- 参考[校内道路来源](https://www.fdsm.fudan.edu.cn/nwmba/2009/0401/c248a17146/page.htm)、[校园周边交通](https://faculty.fudan.edu.cn/wangxin/zh_CN/zdylm/651903/list/index.htm)及校图增加周边道路和别称。俗称与门牌仅用于查找。
- 教职工住宅、一至十二舍、国定路教师公寓、玖园的多栋轮廓按校图区分。五舍绘制 11 处、十舍绘制 10 处，均为地图中的几何分块数。复旦源的楼群与相辉堂草坪可单独检索。绿化屋面、老建筑灰瓦、体育馆金属屋顶按公开影像和用途示意。
- 分区、校园边界及校车上车点均为近似位置。按楼名和层级核对标注与模型，不推定室内房间、车位或出行路线。

## 重建

普通打包直接使用 `public/atlas` 和 `src/atlas`，无需联网或安装地理处理依赖。

1. 准备 Python、PyMuPDF、OpenCV、NumPy 和 Shapely 2.1。在 `artifacts/geodata` 中放入上海提取的 `city.gpkg`，在该目录运行 `python ../../scripts/geodata.py` 得到旧版基础几何。保留源仓库中的 `src/places.json`、`src/regions.json` 和 `src/roads.json`。
2. 将上述校图原件存为 `artifacts/geodata/handan/official.pdf`。回到仓库根目录运行 `python scripts/handan.py`，得到 `src/atlas/handan.json` 和 `artifacts/geodata/handan/plate.json`。
3. 其他校区按各自说明生成。设好 `FDUNAV_ROOT`，使用宿主依赖中的 `@napi-rs/canvas` 运行 `node scripts/atlas.cjs`，再运行 `python scripts/silhouettes.py` 以生成包含中庭和侧墙的选区。改变楼体后，底图、标签高度、选区必须一起更新。

4. 运行 `python scripts/check_atlas.py` 对全部几何、注册的地点、成组楼体和道路进行检查，结果保存在 `artifacts/building-audit`。执行 `python scripts/shuttle.py` 可从对应版本的总务处原表重建内置班表。
