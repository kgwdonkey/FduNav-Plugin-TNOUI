# 江湾校区地图

这张离线地图覆盖江湾校区以及国权北路以西的生活园区。图中有 77 个可检索地点，其中 58 个带有建筑或场地轮廓，37 个按校图、航拍或相邻地物示意定位并用 `approx` 标记。另有 12 条可选中道路、87 段未命名或补绘的通道。教学中心、科研区、体育与月湖、北园区、生活园区是浏览分区，仅用于地图定位。

## 图层和校核

- 基础地物使用 [Geofabrik 上海数据](https://download.geofabrik.de/asia/china/shanghai.html) 的 2026-12-09 快照。地图数据 © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright)，ODbL 1.0。底图包含校园及周边街区的 552 个建筑绘制单元。化学楼按庭院分片，绘制单元数不代表楼宇数。
- 以复旦基本建设处[江湾校区校园地图](https://jijian.fudan.edu.cn/c9/cb/c43607a641483/page.htm)及其 [2024 年校图 PDF](https://jijian.fudan.edu.cn/_upload/article/files/5a/a0/7051518f4a5fa076f335981c346f/a0ef29f7-bf7e-4d03-a628-60e2d36c9a9b.pdf)核对 1 至 6 号门、生活园区地道、教学楼、宿舍编号与经纬路网。复旦大学[四校区航拍](https://m.thepaper.cn/baijiahao_7152818)的江湾部分用于对照一号门至中心广场轴线、荷花池中的树岛、法学楼朝向和沿路植被。参考照片、校图和卫星影像均未打包。
- OSM 把国权北路以西的生活园区单独列为住宅用地，本图将该地块纳入校区。按校图修正北园区 1 号楼与生活园区教师公寓编号。教师公寓 5 至 14 号共用五个建筑基底，按校图左右顺序区分门牌，分界线为近似位置。
- 北园区楼高参考[复旦融媒体中心关于四幢 19 层宿舍和新食堂的报道](https://news.fudan.edu.cn/2024/0220/c239a139238/page.htm)。图书馆采用[李兆基图书馆地上四层](https://fuedf.fudan.edu.cn/79/02/c31621a424194/page.htm)，融合创新二号楼按[地上九层设计资料](https://czzx.fudan.edu.cn/36/91/c51235a800401/page.htm)和[项目位置](https://jijian.fudan.edu.cn/_t315/62/bd/c6583a418493/page.htm)标注。另核对[校区物业清单](https://czzx.fudan.edu.cn/16/c4/c51235a792260/page.htm)中的教学 A 楼、智华楼（B 楼）及科研楼名称。未掌握层数的建筑保留空值。
- 经一路至经五路、纬二路至纬八路和韶华大道以基建处校图走向为准。[校方道路命名说明](https://news.fudan.edu.cn/2020/1019/c45a106697/page.htm)说明经四路与纬四路相连，图中按校图合并为一条，保留纬四路检索。道路名称征集稿中的备选路名没有当作正式路名。河道采用[校方说明](https://news.fudan.edu.cn/2020/0304/c45a104250/page.htm)中的命名，同时保留原名检索。
- [江湾校区运动场](https://fudan.edu.cn/2019/0426/c525a96269/page.htm)和[2025 年会议交通指南第 5 页](https://napp.fudan.edu.cn/event/52/attachments/283/554/Arrival_Guide_NUCLEAR2025.pdf#page=5)用于核对体育场地、保健站和教学楼校车点。球场细分、学校中轴景观、支路及树带为示意，未实测道路宽度和单株树木。五号门以[历史经停通知](https://jwb.fudan.edu.cn/10/aa/c43689a659626/page.htm)定位，不代表当前班次必停。
- [2026 年 10 月江湾校区联席会议](https://jwb.fudan.edu.cn/1e/ce/c43690a794318/page.htm)说明数学科学楼施工、学生宿舍二期即将开工。按[数学科学楼地块说明](https://cz.fudan.edu.cn/cms/contentwh/download.htm?attachmentid=c053977bed8c448ba656791aa6fe6e95#page=29)及[宿舍二期选址](https://xxgk.fudan.edu.cn/_upload/article/files/9b/88/79596d4d4918b6b6909d92cddc18/690aeb92-7941-4756-8de3-dc03075a5a2f.pdf#page=29)标注约略位置，未把规划中的楼宇当作已开放的建筑绘制。楼宇、校车、出入口以学校现场指示为准。

## 重建与检查

使用 Python 3 和 Shapely 2.1，将同一快照的 GeoPackage 放在 `artifacts/geodata/city.gpkg`，从插件根目录执行 `python scripts/jiangwan.py`。脚本以只读模式打开地图源，输出 `src/atlas/jiangwan.json` 和 `artifacts/geodata/jiangwan/plate.json`。底图与交互数据共用北朝上的局部投影。经纬度基准为 WGS84，原点 (121.5019, 31.3384) 投至 (720, 450)，向东每度 95,200 单位，向北每度使 y 减少 110,900 单位。

脚本会检验校区范围、唯一名称、全部分区锚点、地点与轮廓的对应关系、道路标注和建筑层数数组长度。源文件中的要素序号依赖指定的快照，更换日期时要重新核对。
