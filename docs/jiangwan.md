# 江湾校区地图

江湾校区地图覆盖主校园及国权北路以西的生活园区。1.7.0 收录 131 个地点，其中 84 个具有可选轮廓，91 个以 `approx` 标明近似位置。另有 12 条校内道路、13 条周边道路和 165 段支路或步行线。近景可以按地点检索，右侧「校门」集中查看 6 个编号门和 2 个生活园区入口。后两处按校图和道路交接位置示意，不能据此判断当日通行状态。

| 浏览分区 | 地点 | 可查内容 |
| --- | ---: | --- |
| 教学中心 | 26 | A 教学楼、智华楼、教学连廊、法学楼南北翼、图书馆、宣传栏校车站 |
| 科研区 | 28 | 两座交叉学科楼、物理科研楼、化学楼、日湖、2 号门及附近快递站 |
| 体育与月湖 | 34 | 综合体育馆、球场、月湖、荷花池、食堂、生活服务平台、医疗服务点 |
| 北园区 | 15 | 新园区 1 至 4 号楼、北食堂、物业服务点、网络服务办公室 |
| 生活园区 | 28 | 学生宿舍、教师公寓、学生活动中心、光华餐厅、地道及国政路一侧的快递中心 |

## 最新资料与地图表达

校图沿用[复旦大学基建处的 2024 年版本](https://jijian.fudan.edu.cn/c9/cb/c43607a641483/page.htm)。主要地物根据截至 2026 年 12 月可核对的公告补录。没有逐栋实测高度，也没有用示意范围推断施工围栏或实际通行路线。

- [秋季后勤服务通知](https://www.xyfw.fudan.edu.cn/07/f9/c16531a788473/page.htm)的餐饮和快递附件及[校方新生指南](https://xxgk.fudan.edu.cn/09/54/c5200a788820/page.htm)用于定位国政路 6 号、2 号门北侧和食堂东侧生活服务平台三处快递点。另参考[校园物业说明](https://zongwuchu.fudan.edu.cn/39406/list.htm)、[学校网络服务说明](https://ecampus.fudan.edu.cn/xxzysswl/list.htm)和[江湾校区黄页](https://jwb.fudan.edu.cn/43685/list.htm)区分新老园区。
- [江湾校区工作通报](https://jwb.fudan.edu.cn/1e/ce/c43690a794318/page.htm)、[宿舍二期施工招标](https://czzx.fudan.edu.cn/e6/6b/c51235a779883/page.htm)、[融合创新二号楼装修项目](https://czzx.fudan.edu.cn/2f/14/c51235a798484/page.htm)与[月湖水上运动设施说明](https://fdpx.fudan.edu.cn/1d/10/c13570a793872/page.htm)分别用于区分施工、建设用地、装修项目和方案阶段。图中琥珀色斜线仅表示数学科学楼和宿舍二期的概略区域。码头只定位到月湖一带。一号与二号交叉学科楼之间的空地标为方案阶段。未明确位置的拟建楼不画成已开放楼宇。
- [一号交叉学科楼会场资料](https://napp.fudan.edu.cn/event/53/attachments/27/61/Arrival_Guide.pdf#page=6)和[软件学院公布的办公室](https://software.fudan.edu.cn/xybgs/list.htm)用于核对室内地点。在地点卡中可从建筑进入楼内设施，或从设施返回所属建筑。相关选区只代表楼体。
- 校图上的 27 个参照点中有 26 个参与稳健拟合，配准残差中位数约 3.9 个图面单位。提取 264 块绿地与 35 片铺装，按建筑和水岸裁切。调整经一路至经三路的桥面、6 号门人行地道、主广场与韶华大道绿化，补入教学楼、化学楼和交叉学科楼的中庭空隙。平面与斜俯视共用楼体基底，树冠及屋面纹理为绘制效果。配准差不能直接解读成实地精度。

## 图层和校核

- 基础地物使用 [Geofabrik 上海数据](https://download.geofabrik.de/asia/china/shanghai.html) 的 2026-12-09 快照。地图数据 © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright)，ODbL 1.0。底图包含校园及周边街区的 552 个建筑绘制单元。化学楼按三个庭院开孔，绘制单元数不代表楼宇数。
- 以复旦基本建设处[江湾校区校园地图](https://jijian.fudan.edu.cn/c9/cb/c43607a641483/page.htm)及其 [2024 年校图 PDF](https://jijian.fudan.edu.cn/_upload/article/files/5a/a0/7051518f4a5fa076f335981c346f/a0ef29f7-bf7e-4d03-a628-60e2d36c9a9b.pdf)核对 1 至 6 号门、生活园区地道、教学楼、宿舍编号与经纬路网。复旦大学[四校区航拍](https://m.thepaper.cn/baijiahao_7152818)的江湾部分用于对照一号门至中心广场轴线、荷花池中的树岛、法学楼朝向和沿路植被。参考照片、校图和卫星影像均未打包。
- OSM 把国权北路以西的生活园区单独列为住宅用地，本图将该地块纳入校区。按校图修正北园区 1 号楼与生活园区教师公寓编号。教师公寓 5 至 14 号共用五个建筑基底，按校图左右顺序区分门牌，分界线为近似位置。
- 北园区楼高参考[复旦融媒体中心关于四幢 19 层宿舍和新食堂的报道](https://news.fudan.edu.cn/2024/0220/c239a139238/page.htm)。图书馆采用[李兆基图书馆地上四层](https://fuedf.fudan.edu.cn/79/02/c31621a424194/page.htm)，融合创新二号楼按[地上九层设计资料](https://czzx.fudan.edu.cn/36/91/c51235a800401/page.htm)和[项目位置](https://jijian.fudan.edu.cn/_t315/62/bd/c6583a418493/page.htm)标注。另核对[校区物业清单](https://czzx.fudan.edu.cn/16/c4/c51235a792260/page.htm)中的教学 A 楼、智华楼（B 楼）及科研楼名称。未掌握层数的建筑保留空值。
- 经一路至经五路、纬二路至纬八路和韶华大道以基建处校图走向为准。[校方道路命名说明](https://news.fudan.edu.cn/2020/1019/c45a106697/page.htm)说明经四路与纬四路相连，图中按校图合并为一条，保留纬四路检索。道路名称征集稿中的备选路名没有当作正式路名。河道采用[校方说明](https://news.fudan.edu.cn/2020/0304/c45a104250/page.htm)中的命名，同时保留原名检索。
- [江湾校区运动场](https://fudan.edu.cn/2019/0426/c525a96269/page.htm)和[2025 年会议交通指南第 5 页](https://napp.fudan.edu.cn/event/52/attachments/283/554/Arrival_Guide_NUCLEAR2025.pdf#page=5)用于核对体育场地、保健站和教学楼校车点。球场细分、学校中轴景观、支路及树带为示意，未实测道路宽度和单株树木。五号门以[历史经停通知](https://jwb.fudan.edu.cn/10/aa/c43689a659626/page.htm)定位，不代表当前班次必停。
- [2026 年 10 月江湾校区联席会议](https://jwb.fudan.edu.cn/1e/ce/c43690a794318/page.htm)说明数学科学楼施工、学生宿舍二期即将开工。按[数学科学楼地块说明](https://cz.fudan.edu.cn/cms/contentwh/download.htm?attachmentid=c053977bed8c448ba656791aa6fe6e95#page=29)及[宿舍二期选址](https://xxgk.fudan.edu.cn/_upload/article/files/9b/88/79596d4d4918b6b6909d92cddc18/690aeb92-7941-4756-8de3-dc03075a5a2f.pdf#page=29)标注约略位置，未把规划中的楼宇当作已开放的建筑绘制。楼宇、校车、出入口以学校现场指示为准。

## 重建与检查

使用 Python 3、Shapely 2.1、PyMuPDF、NumPy 和 OpenCV。将同一快照的 GeoPackage 放在 `artifacts/geodata/city.gpkg`，将上面的 2024 年江湾校图 PDF 保存为 `artifacts/geodata/jiangwan/jw0.pdf`。从插件根目录执行 `python scripts/jiangwan.py`，接着用 `node scripts/atlas.cjs jiangwan` 重绘两种视图。四校区的几何就绪后，执行 `python scripts/silhouettes.py` 和 `python scripts/check_atlas.py` 更新选区并验证。脚本以只读模式打开地图源，输出 `src/atlas/jiangwan.json` 和 `artifacts/geodata/jiangwan/plate.json`。底图与交互数据共用北朝上的局部投影。经纬度基准为 WGS84，原点 (121.5019, 31.3384) 投至 (720, 450)，向东每度 95,200 单位，向北每度使 y 减少 110,900 单位。

脚本会检验校区范围、唯一名称、全部分区锚点、地点与轮廓的对应关系、道路标注和建筑层数数组长度。源文件中的要素序号依赖指定的快照，更换日期时要重新核对。
