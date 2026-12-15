# 新秩序 · 复旦校园

为 [FduNav Desktop](https://github.com/CPJiNan/FduNav-Desktop) 制作的 TNO 风格整窗主题。把课表、通知、待办、校园地图和功能插件放在同一张校园工作台上。地图与美术资源随插件安装，无需运行游戏。

[下载含食堂查询的标准版](https://github.com/kgwdonkey/FduNav-Plugin-TNOUI/releases/latest/download/package.zip) · [版本记录与校验值](https://github.com/kgwdonkey/FduNav-Plugin-TNOUI/releases) · [反馈问题](https://github.com/kgwdonkey/FduNav-Plugin-TNOUI/issues)

![校园地图与事件工作台，使用模拟数据](https://raw.githubusercontent.com/kgwdonkey/FduNav-Plugin-TNOUI/v1.4.1/docs/campus.png)

## 安装与更新

**从 v1.4.1 起，食堂查询已并入标准版。** 使用旧标准版的用户升级后，宿主会停用此插件并取消原有整窗选择。请查看新增的网络和复旦统一身份权限，确认后重新启用并选择主题。旧食堂查询版的权限没有变化。历史下载名 `package-dining-opt-in.zip` 指向与 `package.zip` 完全相同的文件。

1. 从上方下载 `package.zip`，保持 ZIP 原样。GitHub 自动生成的源码压缩包仅用于开发。
2. 进入 FduNav 的「设置 → 插件 → 安装插件 → 从压缩包安装」，选择下载的 ZIP。
3. 查看权限并启用，选择「使用整窗界面」。插件 ID 保持为 `local.fdunav.tnoui`。
4. 要退出主题，可在插件管理中点「恢复默认界面」。主题加载失败时可使用宿主安全模式。

本页截图来自隔离演示环境，课程、图书馆和校园服务读数均为模拟数据。

## 操作

- 首次载入整窗主题时，轮换「光华楼日暮」「江湾图书馆晨光」「子彬院雨景」和九句开屏短语。只保存轮换序号。可点「跳过」、按 Esc、回车或空格。打开「应用目录 → 回看开屏」可重播。刷新同一窗口不会再次播放。开屏始于 FduNav 装载整窗插件，宿主启动前的阶段保持原样。
- 各功能默认在小窗打开。拖动标题栏的点阵、标题或横线可移动小窗。双击标题栏空白处或按右上角方框可铺满顶栏下方的工作区，再操作一次还原。左侧标题下拉框用于切换布局。拖动和放大不会同时拖动底图。
- 同一时间只显示一个功能窗。切换功能会替换旧窗口。点 ×、再次点击当前导航按钮或在没有编辑焦点的面板按 Esc，直接回到地图。想回到原来的工作台，可点地图左上方的展开按钮或顶栏仪表盘。通知里的「返回通知列表」等页面内部操作保留各自的用途。
- 小窗会记住本次加载期间各页面的位置。改变 FduNav 主窗口大小时会自动调整，保证标题栏和控制按钮仍在窗口内。登录、首次配置等必须完成的页面保留原有流程。
- 左键点左上 FduNav 指南针图标或按 Q 开合校园总览，右键打开应用目录。点击 FduNav 返回地图。快捷键避开输入框、组合输入及外部页面。填写表单时 Esc 优先退出编辑。
- 在应用目录按常用功能、地图与工作台、扩展页面查找入口。侧栏标题本身就是切换布局的下拉框。
- 通知详情会清除正文前后的空段，隐藏和页首一致的重复标题，按段落整理常见的中文 PDF 硬换行。右上方「原始换行」可恢复原文布局。图片、表格和附件沿用宿主渲染。阅读时，鼠标放到面板外的地图上即可缩放或拖动，放回正文继续阅读。
- 用标题下拉框切换事件与决议、校园总览、校区地图、教学周报。折叠分组或滚动列表不会移动底图。关闭时不会自动打开前一个功能。布局偏好写入插件存储，本次窗口内的页面、地图、选区和主侧栏状态保存在会话中。退出账号后清除。第三方页面自行管理未提交的输入。
- 地图支持左键或中键拖动，包括从地名起拖。滚轮和触控板围绕光标缩放。双击空白放大，右下百分比按钮复位，眼睛切换地名。邯郸近景和四校区总图分别记住视野。常见窗口下，距离地图边缘约 48 至 84 像素即可触发平移。鼠标悬停约 160 毫秒开始，按住拖动时约 65 毫秒开始，移动速度随接近边缘而增加。移回内部、松开拖动或切走窗口时停止。点击地名或已有轮廓的楼体打开地点窗，重按同一地名或点击空白关闭。
- 按 F 或点放大镜查找地点，可输入「光草」「五教」「H6301」「北区12号楼」等。用上下键和回车定位。在「校区地图」小图中选分区，或在周课表里选中有可识别地点的课程后点击「地图定位」。
- 邯郸近景中的金色道路可按路名或直接点线选中。按 F 搜索「光华大道」「日月东路」「相伯路」等，或选择「校内道路」。选中时整段着色，点沿路地标可继续定位。缩小地图时会隐藏一部分路名，减少与楼名的重叠。
- 校园卡需要单独点击「查询余额」或「刷新余额」，必要时会要求身份验证。「查看消费记录」需另行点击。首页、全局刷新、组件页和定时更新不发起余额查询。查询结果仅在当前登录会话的内存中共享。
- 周报以「每周课时」汇总所选周，图中各列为周一至周日的节数。课表按每节等高排版，跨节课只画一次。同一教学班、教师和时段的多个教室按周合并，独立的重叠课程并列。点课程可查看全名和教室，分别定位到已识别的教学楼。宽度在 760 像素以内改为按天查看，日期下方短线表示有安排。完整日历以实际起止时间显示和编辑，显示层合并不改原课表。任务树可以搜索、调节比例和更新完成状态。节点连线表示分组。

![选中光华大道后查看沿路地标](https://raw.githubusercontent.com/kgwdonkey/FduNav-Plugin-TNOUI/v1.4.1/docs/road.png)

## 地点数据

- 理科图书馆、文科图书馆及校区标记使用 FduNav 的图书馆客流服务。点开可看分馆人数和更新时间，支持手动刷新。没有独立数据时不拿校区总数填充。图书馆、食堂、教学楼的地点卡片同时列出当天匹配的安排。
- 旦苑、北区食堂、南区食堂显示[校方常规供餐时段](https://www.xyfw.fudan.edu.cn/39407/list.htm)和[校方就餐指数入口](https://my.fudan.edu.cn/simple_list/stqk)。以[复旦大学的指标说明](https://news.fudan.edu.cn/2020/1020/c1559a106703/page.htm)为准，近五分钟的刷卡次数和学期峰值可用于参考客流，不能推出正在排队的人数。
- 食堂查询使用的权限为 `net`、`fudan-uis` 和单一来源 `https://my.fudan.edu.cn`。仅在点击「查询就餐指数」时发起只读请求，结果在内存中展示五分钟，退出账号清空。校方页面可能仅在用餐时段提供数据，未开放时不会用零值代替。已在原生 FduNav 上通过旧查询版验证实际午餐时段的响应，新标准包在隔离环境另行核验权限、请求和显示。解析参考[旦夕的公开接口实现](https://github.com/DanXi-Dev/DanXi/blob/b3d18e5b836f62c89ea9b63ef63a89e174bd8f9e/lib/repository/fdu/data_center_repository.dart)，只读取标量数组，不执行页面脚本。

## 扩展兼容

仅声明 views.app。普通插件管理、市场和安装入口在主题内。第三方独立页面按宿主发布的路由和区域挂载，拖动、最大化和还原时同步更新宿主页面位置，扩展自身的配色和输入不受主题覆盖。支持设置插槽的宿主直接挂载扩展设置，可切回内置面板。旧版宿主要在「原生插件管理」里切到相应分类。

支持[通用外观参数](https://github.com/kgwdonkey/FduNav-Plugin-Codex/tree/v1.4.1/integrations/appearance)的设置扩展和页面可沿用主题的深色面板、青色强调色、紧凑按钮和内边距。已适配 Codex 连接 v1.4.1。进入 LLM 分类时默认显示已启用的扩展，点「使用内置面板」切换，离开后再次进入会恢复扩展。主动打开宿主原版设置时保留宿主自己的外观。

API 1 只允许插件控制自己的桌面组件。需要打开其他插件的桌面组件时，点「在原生窗口管理」后在原生插件管理器中打开，返回时在原生「插件」页按 Esc。内置页面替换和原生操作覆盖同样由宿主负责。主题没有修改宿主、第三方插件代码或它们的存储。

## 地图与字体

邯郸图包含 298 个原有地点和 12 条可检索道路或通道，另有 4 个校区入口。道路图层沿用本机 OSM 底图，按校园区域裁切。附带 158 段未命名的支路或步行线段，分段数不等于独立道路数。「本部北区通道」为示意名称，可按数据源中的俗称「本北高速」检索。地标由地图距离选取，不能据此判断实际通行和出入口。编号楼按所在片区区分，图上只显示当前比例下能排得开的标注。地图来自 Geofabrik 上海 2026-12-09 的 OSM 提取。对照[复旦大学基建处邯郸校区地图](https://jijian.fudan.edu.cn/_t315/ef/9d/c6542a782237/page.htm)补录部分校门和场馆，以「近似位置」标示。[四校区地址](https://fudan.edu.cn/453/list.htm)来自复旦大学。地点数据并未逐栋现场核验，示意图不用于导航。

界面标题、控件和正文沿用插件管理页的系统无衬线字族。读数与西文标志使用 Aldrich，包内保留原站酷庆科黄油体子集。字体采用 SIL OFL，见 Title-OFL.txt 和 OFL.txt。配色参考本机模组与汉化版的字体配置。顶栏和开屏使用 FduNav-Desktop 仓库自带的 resources/icon.png，另有 32 枚内置矢量图标。

## 许可与致谢

本项目为独立制作的主题。源代码采用 [AGPL-3.0](LICENSE)，包含对 CPJiNan/FduNav-Desktop、JackeryTU/FduNav-Plugin-BlueArchive、CPJiNan/FduNav-Plugin-RhineLabUI 和 FduNav-Plugin-Wallpaper 的代码复用与修改。依赖声明见 THIRD_PARTY.md。Aldrich 字体来自 google/fonts，授权见 OFL.txt。

部分图标、按钮与纸张纹理来自 The New Order 模组，版权归原作者。第三方美术资源不随代码一并按 AGPL 授权。校区徽章和图标中包含生成的插画。

地图数据 © OpenStreetMap contributors，ODbL 1.0，https://www.openstreetmap.org/copyright 。上海提取来自 https://download.geofabrik.de/asia/china/shanghai.html 。区域轮廓参考 https://datav.aliyun.com/portal/school/atlas/area_selector 。路网、建筑与标签经过取舍及绘图处理。

光华楼照片来自 Wikimedia Commons。Roalood 的 GuanghuaTower.jpg 采用 CC BY-SA 3.0（https://commons.wikimedia.org/wiki/File:GuanghuaTower.jpg 、https://creativecommons.org/licenses/by-sa/3.0/），谢宇杰的 Guanghua Tower of Fudan University.jpg 采用 CC BY-SA 4.0（https://commons.wikimedia.org/wiki/File:Guanghua_Tower_of_Fudan_University.jpg 、https://creativecommons.org/licenses/by-sa/4.0/）。按版面取景调色，照片部分沿用相应许可。日暮开屏插画由内置 imagegen 以 Roalood 照片为建筑参考，重新绘制构图、天空、人物与日暮光影，插画沿用 CC BY-SA 3.0。江湾图书馆晨光参考 [Nanmus 的江湾图书馆照片](https://commons.wikimedia.org/wiki/File:Fudan_Jiangwan_Library.png)，子彬院雨景参考 [Roalood 的子彬院照片](https://commons.wikimedia.org/wiki/File:ZibinYuan.jpg)。两幅重绘插画保留建筑特征、变换光照和取景，沿用 [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/)。详见[开屏素材说明](https://github.com/kgwdonkey/FduNav-Plugin-TNOUI/blob/v1.4.1/开屏素材说明.md)。

## 开发

需要 Git、Node.js 24、npm 和 Python 3。以下命令将宿主和主题放在同一父目录中，并固定本版使用的[宿主源码版本](https://github.com/CPJiNan/FduNav-Desktop/commit/bdd393d70eeb1a3f21d75f864b67ae60725be88b)。插件默认使用相邻宿主的依赖。设置 `FDUNAV_ROOT` 可让类型检查、构建及测试共用指定的宿主源码和 SDK。打包前安装该目录的依赖。运行时按能力识别设置插槽，旧版保留内置设置。内置界面随主题发布，需要重新构建才能取得上游界面修复。

```sh
git clone https://github.com/CPJiNan/FduNav-Desktop.git
git -C FduNav-Desktop checkout --detach bdd393d70eeb1a3f21d75f864b67ae60725be88b
npm --prefix FduNav-Desktop ci
git clone --branch v1.4.1 https://github.com/kgwdonkey/FduNav-Plugin-TNOUI.git
cd FduNav-Plugin-TNOUI
npm test
npm run package
python scripts/dining.py
```

`npm run package` 对统一版本进行类型检查和构建。最后一步只为历史下载链接复制同一安装包。要执行隔离窗口测试，先为同一份宿主源码运行 `npm run build`，再在本项目运行 `npm run test:electron`。测试旧宿主时，`FDU_TEST_HOST` 可指定其构建目录，`FDU_EXPECT_SETTINGS=no` 用于验证无设置插槽时的内置面板。

构建无需地理数据源文件。若要重绘底图，可在 artifacts/geodata 放入解压后的 city.gpkg，进入该目录运行 python ../../scripts/geodata.py，再回项目根目录依次运行 python scripts/places.py、python scripts/roads.py 和 node scripts/plate.cjs。生成脚本依赖 Shapely 和相邻宿主的 @napi-rs/canvas，区域序号只适用于上述地理数据版本。字体子集可通过 FontTools 和放在 artifacts/HuangYou.ttf 的上游 ZCOOLQingKeHuangYou-Regular.ttf 运行 python scripts/title.py 重建。
