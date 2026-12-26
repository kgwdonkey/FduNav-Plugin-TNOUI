# 新秩序 · 复旦校园

**v2.0.2 仅支持提供插件 API 2 的 FduNav 桌面端。** [桌面版 2.0.2](https://github.com/kgwdonkey/FduNav-Plugin-TNOUI/releases/download/v2.0.2/package.zip) 与 [移动端及旧桌面端 1.8.0](https://github.com/kgwdonkey/FduNav-Plugin-TNOUI/releases/download/v1.8.0/package.zip) 使用相同的插件 ID。手机和平板请保留 1.8.0，跳过 2.x 桌面版更新。

为 [FduNav Desktop](https://github.com/CPJiNan/FduNav-Desktop) 和 [FduNav Mobile](https://github.com/CPJiNan/FduNav-Mobile) 制作的 TNO 风格整窗主题。把课表、通知、待办、校园地图和功能插件放在同一张校园工作台上。地图与美术资源随插件安装，无需运行游戏。

[版本记录与校验值](https://github.com/kgwdonkey/FduNav-Plugin-TNOUI/releases) · [反馈问题](https://github.com/kgwdonkey/FduNav-Plugin-TNOUI/issues)

![江湾校区斜俯视与今日安排](https://raw.githubusercontent.com/kgwdonkey/FduNav-Plugin-TNOUI/main/docs/screenshots/jiangwan.png)

[查看实机截图集](https://github.com/kgwdonkey/FduNav-Plugin-TNOUI/blob/main/docs/screenshots/README.md) · [江湾地图依据与范围](https://github.com/kgwdonkey/FduNav-Plugin-TNOUI/blob/main/docs/jiangwan.md) · [同楼多节课](https://raw.githubusercontent.com/kgwdonkey/FduNav-Plugin-TNOUI/main/docs/map-agenda.png)

## 安装与更新

**安装包与源码构建**　v2.0.2 的 Release 附件 `package.zip` 对应本地桌面构建 `package-api2.zip` 和 `dist-desktop`。源码中仍保留 1.8.2 的兼容构建配置，本地生成的同名 `package.zip` 属于 API 1。安装时请按上方版本链接选择。新版宿主需要重新确认启用，API 2 没有原来的分项权限清单，请仅启用可信来源的插件。

**桌面 API 2 专用版 2.0.2**　主窗口比主题更晚读完账号和消息偏好时，扩展设置会在等待期间有限次重试挂载。切换分类会取消等待，宿主明确要求登录或补全偏好时仍需完成设置。超过自动等待时间，可点「重试」。临时进入原生设置再返回时，主题会保留被覆盖的浮窗尺寸，避免把暂时隐藏误判为用户关闭页面。

**1.8.2 与 2.0.1**　未完成登录或消息偏好时，可以从插件管理返回当前设置步骤。切回内置设置后恢复摘要入口。打开摘要后主动前往其他页面，迟到的通知内容不会打断导航。勾选待办后继续选中原任务。小窗失焦后停止拖动。退出地点检索后，键盘焦点回到检索按钮。图层筛选框先按 Esc 退出编辑，再按一次关闭面板。手机地图工具可通过 Esc、切换校区或再次点「地图」收起。

**1.8.1 与 2.0.0**　账号无法确认时会收起个人工作台，重试通过后重新加载。任务树在更改完成状态前重新核对登录会话和待办内容，如有变更，请核对最新内容再操作。手动刷新期间切回窗口不会让旧缓存覆盖新课表。

**1.8.0 支持移动端。** 电脑、手机和平板使用同一个 `package.zip`。安装包按宿主加载对应的界面，地图和开屏素材共用一份。由 1.7.0 升级无需新增权限。请使用上方 1.8.0 固定版本链接。

**1.6.0 新增校车班表更新。** 因为新增总务处公开站点 `https://www.xyfw.fudan.edu.cn`，从 1.5.0 升级时，宿主可能停用插件并取消整窗选择。请核对权限后重新启用并选择主题。食堂查询从 1.4.1 起已并入标准版。历史下载名 `package-dining-opt-in.zip` 指向与 `package.zip` 完全相同的文件。

1. 按平台选择上方的 `package.zip`，保持 ZIP 原样。更换版本前请先停用当前主题。GitHub 自动生成的源码压缩包仅用于开发。
2. 进入 FduNav 的「设置 → 插件 → 安装插件 → 从压缩包安装」，选择下载的 ZIP。
3. 查看权限并启用，选择「使用整窗界面」。插件 ID 保持为 `local.fdunav.tnoui`。
4. 要退出主题，可在插件管理中点「恢复默认界面」。主题加载失败时可使用宿主安全模式。

桌面截图来自本机运行的 FduNav 桌面窗口。测试在独立临时配置下进行，课程、通知、待办和在馆人数使用模拟数据，校车读取随包时刻表。

## 在手机和平板上使用

- 登录并完成消息偏好设置后，底部可切换「首页」「地图」「课表」「通知」「应用」。首次进入默认打开地图。轻触左上角进入校园总览，轻触日期打开日历。右上角有刷新、插件管理和设置。
- 在地图上单指拖动、双指缩放。点校区名切换近景，点放大镜搜楼名、教室或校车。搜索分类可以横向滑动。地图的下一项日程能定位到教学楼，缺少地点时打开日历。
- 点地名可查看地点和班车。上滑详情标题栏或点「展开」阅读完整内容，下滑可收起，再次下滑关闭。窄屏把详情放在底部，宽屏或手机横屏时切换到左侧。点「工具」可查看四校区总图、校区全景、校门和地名开关。
- 平板旋转或调整分屏宽度时，打开的地点详情和搜索词会保留，地图会给选中的地点留出空间。宽度超过 760 像素时显示整周课表，缩回窄屏后会恢复先前选择的日期。
- 从「应用」进入日报、聊天、邮箱、待办、校园卡和扩展页面。聊天框的软键盘回车可换行，点发送按钮提交。设置分类可左右滑动。手机仪表盘的组件顺序保存在插件存储中。
- 用面板右上角的关闭按钮或底部「地图」返回地图。在原生插件管理器中点「返回整窗界面」回到主题。当前移动端宿主未向插件转发 Android 系统返回键。第三方扩展页面由提供方负责触屏布局。

## 地图与性能

主题比原生仪表盘占用更多内存，尤其是在高分辨率屏幕上缩放和切换校区时。手机登录前不加载校区图块。地图按视野和像素密度选择预览图、整图或高清图块。双指缩放时，地图和标注逐帧跟手，地名、路名和触控区域保持可读大小。移动端复用相邻画面的标注布局，视野移动或缩放到一定幅度时再计算标注避让。松手后保留当前视图，抬起一根手指可以接着拖动。

在清晰度切换点附近小幅来回缩放时，移动端会沿用当前清晰度。显示高清图块时，若视野内不足四块，可复用同一校区、相同视角中最近加载的图块，合计最多保留四块。视野内需要更多时优先显示全部可见图块。支持 `ImageBitmap` 和 `bitmaprenderer` 的浏览器会释放不再使用的位图并取消未完成的加载。旧版 WebView 自动回退到普通图片，内存占用取决于浏览器缓存。图块均来自插件安装包。若在低内存设备上频繁遇到页面重载，可从插件管理器恢复原生界面。

## 地图图层

手机点地图工具栏的「图层」，桌面点右侧「图层」或按 L。改动会立即反映到地图。点关闭按钮或在桌面按 Esc 返回。

- 「分类显示」提供 28 个开关。学生宿舍与教职工住宅分开，校门、校车站、校内路名、周边路名、道路俗称、建设项目、今日安排和服务读数可独立控制。道路描线开关控制高亮线网，底图上的实际路面保留。
- 「单独地名」支持分校区检索和逐项显隐。地点卡上的「隐藏标签」也可以直接隐藏当前地名。单项设置优先，重新切换对应分类会清除该分类的单项设置。
- 用「上课」「出行」「精简」等预设快速替换现有选择，用「恢复默认」还原。图层偏好保存在主题本地存储中。眼睛按钮可临时收起标签，不会清空设置。关闭地名不会影响检索、课表定位或楼体点选，主动选中的地点会临时显示。缩小时自动避让过密的标签。
- 江湾校区新增教学连廊、生活园区门、快递点、楼内服务点、车库和周边公交站。数学科学楼与宿舍二期用琥珀色斜线区分项目范围。手动切换「建设项目」只控制文字标注。

![分类筛选与地图预览](https://raw.githubusercontent.com/kgwdonkey/FduNav-Plugin-TNOUI/main/docs/screenshots/layers.png)

## 桌面操作

- 从 1.6.1 起，教学楼标签按时间列出当天各节课。点开楼名或时间可看课程全名、起止时间和教室。当天已结束的课程保留在图上，同一节课的多个教室按楼归组。

- 首次载入整窗主题时，轮换「光华楼日暮」「江湾图书馆晨光」「子彬院雨景」和九句开屏短语。只保存轮换序号。可点「跳过」、按 Esc、回车或空格。打开「应用目录 → 回看开屏」可重播。刷新同一窗口不会再次播放。开屏始于 FduNav 装载整窗插件，宿主启动前的阶段保持原样。
- 各功能默认在小窗打开。拖动标题栏的点阵、标题或横线可移动小窗。双击标题栏空白处或按右上角方框可铺满顶栏下方的工作区，再操作一次还原。左侧标题下拉框用于切换布局。拖动和放大不会同时拖动底图。
- 同一时间只显示一个功能窗。切换功能会替换旧窗口。点 ×、再次点击当前导航按钮或在没有编辑焦点的面板按 Esc，直接回到地图。想回到原来的工作台，可点地图左上方的展开按钮或顶栏仪表盘。通知里的「返回通知列表」等页面内部操作保留各自的用途。
- 小窗会记住本次加载期间各页面的位置。改变 FduNav 主窗口大小时会自动调整，保证标题栏和控制按钮仍在窗口内。登录、首次配置等必须完成的页面保留原有流程。
- 左键点左上 FduNav 指南针图标或按 Q 开合校园总览，右键打开应用目录。点击 FduNav 返回地图。快捷键避开输入框、组合输入及外部页面。填写表单时 Esc 优先退出编辑。
- 在应用目录按常用功能、地图与工作台、扩展页面查找入口。侧栏标题本身就是切换布局的下拉框。
- 通知详情会清除正文前后的空段，隐藏和页首一致的重复标题，按段落整理常见的中文 PDF 硬换行。右上方「原始换行」可恢复原文布局。图片、表格和附件沿用宿主渲染。阅读时，鼠标放到面板外的地图上即可缩放或拖动，放回正文继续阅读。
- 用标题下拉框切换事件与决议、校园总览、校区地图、教学周报。折叠分组或滚动列表不会移动底图。关闭时不会自动打开前一个功能。布局偏好写入插件存储，本次窗口内的页面、地图、选区和主侧栏状态保存在会话中。退出账号后清除。第三方页面自行管理未提交的输入。
- 地图支持左键或中键拖动，包括从地名起拖。滚轮和触控板围绕光标缩放。双击空白放大，右下百分比按钮复位，眼睛切换地名。四个校区与上海总图分别记住视野。常见窗口下，距离地图边缘约 48 至 84 像素即可触发平移。鼠标悬停约 160 毫秒开始，按住拖动时约 65 毫秒开始，移动速度随接近边缘而增加。移回内部、松开拖动或切走窗口时停止。点击地名或已有轮廓的楼体打开地点窗，重按同一地名或点击空白关闭。
- 按 F 或点放大镜查找地点，可输入「光草」「五教」「H6301」「北区12号楼」等。用上下键和回车定位。在「校区地图」小图中选分区，或在周课表里选中有可识别地点的课程后点击「地图定位」。
- 四校区近景中的金色道路可按路名或直接点线选中。按 F 搜索「光华大道」「日月东路」「相伯路」等，或选择「道路」。选中时整段着色，点沿路地标可继续定位。缩小地图时会隐藏一部分路名，减少与楼名的重叠。
- 校园卡需要单独点击「查询余额」或「刷新余额」，必要时会要求身份验证。「查看消费记录」需另行点击。首页、全局刷新、组件页和定时更新不发起余额查询。查询结果仅在当前登录会话的内存中共享。
- 周报以「每周课时」汇总所选周，图中各列为周一至周日的节数。课表按每节等高排版，跨节课只画一次。同一教学班、教师和时段的多个教室按周合并，独立的重叠课程并列。点课程可查看全名和教室，分别定位到已识别的教学楼。宽度在 760 像素以内改为按天查看，日期下方短线表示有安排。完整日历以实际起止时间显示和编辑，显示层合并不改原课表。任务树可以搜索、调节比例和更新完成状态。节点连线表示分组。

![选中光华大道后查看沿路地标](https://raw.githubusercontent.com/kgwdonkey/FduNav-Plugin-TNOUI/v1.4.1/docs/road.png)

## 校车班次

- 在地图上点击校车图标、右侧「校车」，或按 F 检索「校车」「邯郸到江湾」「张江到枫林」。按目的校区切换时自动定位对应上车点。点击「返程」切换反向站点。可查今天、明天、工作日、双休日，展开查看全部发车时间。
- 七处常规上车点按总务处[交通指南](https://www.xyfw.fudan.edu.cn/39409/list.htm)标注。内置[2026 年秋季时刻表](https://www.xyfw.fudan.edu.cn/14/bf/c39309a464063/page.htm)包含工作日 183 班和双休日 43 班。已核对[枫林与张江周末班次调整](https://www.xyfw.fudan.edu.cn/13/d6/c16531a791510/page.htm)。这是按上海时间计算的计划发车时间，未提供车辆位置、剩余座位或实时到达时间。
- 「更新班表」仅在点击时通过宿主发起无身份 GET 请求，从总务处页面读取同站 PDF。检查学期、时刻、方向、线路完整性，成功后在本次会话中使用。断网、格式改变或学期不匹配时保留上次有效版本。节假日、寒暑假与临时停运请核对[总务处公告](https://www.xyfw.fudan.edu.cn/16531/list.htm)。内置班表用于 2026 年 9 月 19 日至 2027 年 1 月 9 日。仅当总务处页面提供同学期明确的完整起止日期且 PDF 校验通过，更新才会采用新的有效期。超出有效期时不预测下一班，仍可手动选择常规工作日或双休日作参考。
- [旦挞的校车接口](https://github.com/DanXi-Dev/DanXi/blob/2d5d9d299f67bb8d52412648ed33f6ef36750078/lib/repository/fdu/bus_repository.dart)需要登录后提交 POST。FduNav 的统一身份请求仅支持 GET，本插件使用上述公开校表，不向校车站点发送账号或定位数据。

## 地点数据

- 邯郸两馆、江湾李兆基图书馆、枫林康泉图书馆、张江图书馆及校区标记使用 FduNav 的图书馆客流服务。点开可看分馆人数和更新时间，支持手动刷新。没有独立数据时不拿校区总数填充。图书馆、食堂、教学楼的地点卡片同时列出当天匹配的安排。
- 旦苑、北区食堂、南区食堂显示[校方常规供餐时段](https://www.xyfw.fudan.edu.cn/39407/list.htm)和[校方就餐指数入口](https://my.fudan.edu.cn/simple_list/stqk)。以[复旦大学的指标说明](https://news.fudan.edu.cn/2020/1020/c1559a106703/page.htm)为准，近五分钟的刷卡次数和学期峰值可用于参考客流，不能推出正在排队的人数。
- 标准包为食堂查询声明 `net`、`fudan-uis` 和食堂来源 `https://my.fudan.edu.cn`。独立桌面版通过 API 2 的 `sessions.fetch` 向同一地址查询。仅在点击「查询就餐指数」时发起只读请求，结果在内存中展示五分钟，退出账号清空。校方页面可能仅在用餐时段提供数据，未开放时不会用零值代替。已在原生 FduNav 上通过旧查询版验证实际午餐时段的响应，新标准包在隔离环境另行核验权限、请求和显示。解析参考[旦夕的公开接口实现](https://github.com/DanXi-Dev/DanXi/blob/b3d18e5b836f62c89ea9b63ef63a89e174bd8f9e/lib/repository/fdu/data_center_repository.dart)，只读取标量数组，不执行页面脚本。

## 扩展兼容

仅声明 views.app。普通插件管理、市场和安装入口在主题内。第三方独立页面按宿主发布的路由和区域挂载，拖动、最大化和还原时同步更新宿主页面位置，扩展自身的配色和输入不受主题覆盖。支持设置插槽的宿主直接挂载扩展设置。旧版宿主要在「原生插件管理」里切到相应分类。

支持[通用外观参数](https://github.com/kgwdonkey/FduNav-Plugin-Codex/tree/main/integrations/appearance)的设置扩展和页面可沿用主题的深色面板、青色强调色、紧凑按钮和内边距。桌面端兼容 Codex 连接 v1.4.1，手机和平板需要支持移动宿主的 Codex 连接构建。进入 LLM 分类时默认显示已启用的扩展。API 2 独立桌面版可点「使用内置面板」。API 1 标准包在新版桌面宿主上可用扩展自带的「原版 LLM 设置」切换，主题的「转到宿主设置」只打开该分类。主动打开宿主原版设置时保留宿主自己的外观。

API 2 独立桌面版可以直接在主题内管理模型配置、检查更新和设置 GitHub 代理。使用新版桌面宿主源码构建的标准包会在 LLM 分类挂载原生设置，启用扩展时优先显示扩展。「关于」的刷新图标会打开原生「关于」，「插件」的刷新和代理设置会打开原生插件管理器，请在其中完成相应操作。旧宿主若不支持内嵌设置，可从原生管理器切换到对应分类。

API 1 只允许插件控制自己的组件。点「在原生窗口管理」后可在宿主打开其他插件的组件。内置页面替换和原生操作覆盖同样由宿主负责。主题没有修改宿主、第三方插件代码或它们的存储。

## 地图与字体

**v1.7.0 四校区地图** 右侧可以直接切换校区。「校区全景」将视野调整到全校区，「斜俯视」显示楼体、院落和屋顶，点「平面图」返回正上方。「切换地名」可以隐藏标注。比例尺只表示水平方向的近似距离。

| 校区与校核记录 | 地点 | 带轮廓 | 可查道路或通道 | 检索示例 |
| --- | ---: | ---: | ---: | --- |
| [邯郸](docs/handan.md) | 383 | 347 | 30 | 光草、HGDF203、复旦源 |
| [江湾](docs/jiangwan.md) | 131 | 84 | 25 | JA201、李兆基图书馆、国帆路 |
| [枫林](docs/fenglin.md) | 70 | 55 | 4 | F2101、康泉图书馆、屋顶田径场 |
| [张江](docs/zhangjiang.md) | 54 | 31 | 8 | Z2104、三星河、生活组团 |

按 F 可在检索窗中筛选校区。输入「二教」等常用简称时优先显示当前校区，明确校区或教室代码时以输入内容为准。校区总图保留四个入口。地点和道路分别统计，共有 638 个地点、67 条可查道路或通道。不同地点可能共用建筑。部分路段以两端地标命名。「本部北区通道」也可按「本北高速」检索。

平面和斜俯视两种地图随插件离线提供，均为示意图。依据[复旦基本建设处校图](https://jijian.fudan.edu.cn/43607/list.htm)、[复旦四校区航拍](https://m.thepaper.cn/baijiahao_7152818)和不同年份的公开资料校核。未实测的楼高、树冠、道路宽度、场地分线经过概化。请按现场指引通行。图书馆人数沿用校方返回的对应分馆数据，餐厅没有独立统计时只提供校方页面入口。

右侧「校门」仅显示各校区入口，再次点击恢复原视野。46 个入口标记包括校门、校内分区入口、地铁入校口及历史校门，不表示当日全部开放。按 F 检索「南区正门」「小吃街」「本北高速」「五舍」或「十舍」。楼群选区按组成建筑展开，馆内服务点标明所在楼体或组团。地图随包离线使用，不含卫星图层。「校园航拍」「校方地图」仅在点击后打开校方的参考资料。

界面标题、控件和正文沿用插件管理页的系统无衬线字族。读数与西文标志使用 Aldrich，包内保留原站酷庆科黄油体子集。字体采用 SIL OFL，见 Title-OFL.txt 和 OFL.txt。配色参考本机模组与汉化版的字体配置。顶栏和开屏使用 FduNav-Desktop 仓库自带的 resources/icon.png，另有 32 枚内置矢量图标。

## 许可与致谢

本项目为独立制作的主题。源代码采用 [AGPL-3.0](LICENSE)，包含对 CPJiNan/FduNav-Desktop、CPJiNan/FduNav-Mobile、JackeryTU/FduNav-Plugin-BlueArchive、CPJiNan/FduNav-Plugin-RhineLabUI 和 FduNav-Plugin-Wallpaper 的代码复用与修改。两套界面的依赖声明分别见 THIRD_PARTY.md 和 THIRD_PARTY_MOBILE.md。Aldrich 字体来自 google/fonts，授权见 OFL.txt。

部分图标、按钮与纸张纹理来自 The New Order 模组，版权归原作者。第三方美术资源不随代码一并按 AGPL 授权。校区徽章和图标中包含生成的插画。

地图数据 © OpenStreetMap contributors，ODbL 1.0，https://www.openstreetmap.org/copyright 。上海提取来自 https://download.geofabrik.de/asia/china/shanghai.html 。区域轮廓参考 https://datav.aliyun.com/portal/school/atlas/area_selector 。路网、建筑与标签经过取舍及绘图处理。

光华楼照片来自 Wikimedia Commons。Roalood 的 GuanghuaTower.jpg 采用 CC BY-SA 3.0（https://commons.wikimedia.org/wiki/File:GuanghuaTower.jpg 、https://creativecommons.org/licenses/by-sa/3.0/），谢宇杰的 Guanghua Tower of Fudan University.jpg 采用 CC BY-SA 4.0（https://commons.wikimedia.org/wiki/File:Guanghua_Tower_of_Fudan_University.jpg 、https://creativecommons.org/licenses/by-sa/4.0/）。按版面取景调色，照片部分沿用相应许可。日暮开屏插画由内置 imagegen 以 Roalood 照片为建筑参考，重新绘制构图、天空、人物与日暮光影，插画沿用 CC BY-SA 3.0。江湾图书馆晨光参考 [Nanmus 的江湾图书馆照片](https://commons.wikimedia.org/wiki/File:Fudan_Jiangwan_Library.png)，子彬院雨景参考 [Roalood 的子彬院照片](https://commons.wikimedia.org/wiki/File:ZibinYuan.jpg)。两幅重绘插画保留建筑特征、变换光照和取景，沿用 [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/)。详见[开屏素材说明](https://github.com/kgwdonkey/FduNav-Plugin-TNOUI/blob/v1.4.1/开屏素材说明.md)。

## 开发

需要 Git、Node.js 24.13 或更高的 24.x、npm 和 Python 3。将两个宿主和主题放在同一个父目录中，按下列版本安装依赖。可通过 `FDUNAV_ROOT` 和 `FDUNAV_MOBILE_ROOT` 分别指定桌面和移动端宿主目录。打包会分别检查两套宿主源码和 SDK，再将两套界面放入同一个 ZIP。更新上游界面后请重新构建主题。

```sh
git clone https://github.com/CPJiNan/FduNav-Desktop.git
git -C FduNav-Desktop checkout --detach a0cf5b9c84eb1496228cb07e8c796feef3606d0c
npm --prefix FduNav-Desktop ci
git clone https://github.com/CPJiNan/FduNav-Mobile.git
git -C FduNav-Mobile checkout --detach efbc89305cc4bf5734127f73ebae116809e43636
npm --prefix FduNav-Mobile install --include=dev --no-package-lock
# 将配套的 FduNav-Plugin-TNOUI 源码放在同级目录
cd FduNav-Plugin-TNOUI
npm test
npm run package
python scripts/dining.py
```

`npm run build:desktop` 只使用桌面端源码，生成可从目录安装的 `dist-desktop`。再运行 `python scripts/package.py --desktop` 即可生成 `package-api2.zip`。`npm run package` 对统一版本进行类型检查和构建。生成地图预览图会用到桌面宿主依赖中的 `@napi-rs/canvas`，安装依赖时请保留可选依赖。最后一步只为历史下载链接复制同一安装包。要执行隔离窗口测试，先为同一份宿主源码运行 `npm run build`，再在本项目运行 `npm run test:electron`。测试旧宿主时，`FDU_TEST_HOST` 可指定其构建目录，`FDU_EXPECT_SETTINGS=no` 用于验证无设置插槽时的内置面板。

在支持 API 2 的桌面宿主上，可分别验证两种安装方式。以下 PowerShell 命令使用临时用户目录和模拟校园数据。省略 `FDU_API_QA` 可运行更长的地图、课表与交互回归。

```powershell
npm run build:desktop
npm run package
$env:FDU_API_QA = 'yes'
$env:FDU_TEST_DESKTOP = 'no'
npm run test:electron
$env:FDU_TEST_DESKTOP = 'yes'
npm run test:electron
Remove-Item Env:FDU_TEST_DESKTOP, Env:FDU_API_QA
```

设置 `FDU_INTERACTION_QA=yes`、清除 `FDU_API_QA` 后再运行 `npm run test:electron`，可专项测试登录入口、扩展与内置设置切换、菜单、失焦拖动、检索与图层焦点、保存结果返回前的任务重排、摘要慢响应等交互。按上文分别设置 `FDU_TEST_DESKTOP=no` 和 `yes` 测试两种包。测试后清除该环境变量以运行完整回归。

移动端回归测试需要已构建的移动宿主和 Python Playwright。可用系统的 `chromium`，也可以通过 `CHROMIUM` 指定浏览器可执行文件。未安装浏览器时先运行 `python -m playwright install chromium`。

```sh
npm --prefix ../FduNav-Mobile run build
python -m pip install playwright
npm run test:mobile
```

测试在临时目录解压本地构建的 `package.zip`，启动移动端 Node 运行时，用 Chromium 的触摸事件驱动真实宿主页和插件。测试使用模拟账号、课表及通知，不提交真实登录。设置 `FDU_MOBILE_CAPTURE=1` 可保存示例截图到 `artifacts/mobile`。另用模拟分享接口检查 JSON 导出完成、用户取消、手动复制、降级对话框关闭和内容清理。原生文件选择、分享、系统返回、软键盘及设备安全区仍需在 Android 和 iOS 真机验收。

用相同模拟数据比较原生仪表盘和主题地图时，请先打包，再运行以下命令。脚本为每次测量启动独立的移动宿主和 Chromium，输出 JSON 记录。

```sh
npm run test:performance -- --runs 3
npm run test:performance -- --viewport tablet --runs 3
npm run test:performance -- --viewport tablet-landscape --runs 3
npm run test:performance -- --mode theme --slowdown 4
```

默认手机视口为 390 × 844，平板竖屏为 834 × 1194，横屏为 1194 × 834，像素比均为 2。默认跳过开屏，使用 `--splash` 可计入开屏动画。每轮静置 16 秒，主题另测单指拖动、双指缩放及两轮校区和页面切换。CPU 百分比以一个逻辑核为 100%，帧间隔来自 `requestAnimationFrame`。Linux 可读取 `/proc` 时还会分别报告渲染进程与 GPU 进程的 PSS，按比例计入共享内存。可选 `--pressure` 在测试末尾模拟 Chromium 内存压力通知。这些数据用于同机比较，不能推算真机功耗或帧率。

日常构建直接使用仓库中的四校区底图，不依赖原始地理数据。重绘流程及各校区的配准资料见[邯郸校区重建说明](docs/handan.md#重建)。设置环境变量 `FDU_MAP_AGENDA_QA=yes` 后运行 `npm run test:electron`，可单独验证地图上的多节课、跨校区定位和窄窗展示。

字体子集可通过 FontTools 和放在 artifacts/HuangYou.ttf 的上游 ZCOOLQingKeHuangYou-Regular.ttf 运行 python scripts/title.py 重建。
