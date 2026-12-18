---
name: PhD 科研工作台 v0.13.0
description: 一体式桌面工作台，内嵌主画布，扇形成果集、三环报表与半圆便签表盘
colors:
  app-background: "#ffffff"
  night-background: "#000000"
  surface-solid: "#ffffff"
  surface-solid-dark: "#202125"
  surface-secondary: "#f1f2f5"
  surface-secondary-dark: "#16171a"
  text-primary: "#191b20"
  text-secondary: "#434851"
  text-muted: "#575e69"
  text-dark: "#f7f7fa"
  text-secondary-dark: "#d3d6dc"
  text-muted-dark: "#b9bec9"
  accent: "#006f6b"
  accent-hover: "#005b58"
  on-accent: "#ffffff"
  accent-dark: "#70b7ff"
  accent-hover-dark: "#99ceff"
  on-accent-dark: "#061d34"
  selection: "#cbeae3"
  selection-ink: "#045752"
  selection-dark: "#204672"
  selection-ink-dark: "#a4d1ff"
  accent-soft: "#ddf2ee"
  success: "#167044"
  success-dark: "#6edb99"
  warning: "#944b12"
  warning-dark: "#ffbe66"
  danger: "#ba303d"
  danger-dark: "#ff8b86"
  danger-subtle: "#ffeeec"
  shell-face: "#f4f6f0"
  shell-face-dark: "#101b30"
  frosted-canvas: "#f5f7f4"
  frosted-canvas-dark: "#151f32"
  frosted-caption: "#475a58"
  frosted-caption-dark: "#c0cfe5"
  frosted-success: "#106b3d"
  frosted-danger: "#b92a39"
  wallpaper-mint: "#79c9bb"
  wallpaper-apricot: "#f2ad81"
  wallpaper-lagoon: "#80d8ca"
  garden-ink: "#102f34"
  garden-ink-dark: "#f5fbff"
  garden-soft-ink: "#334c50"
  garden-soft-ink-dark: "#d7e2ee"
  ticket-stock: "#fffcf2"
  ticket-stock-dark: "#282829"
  ticket-ink: "#252821"
  ticket-ink-dark: "#faf4e6"
  report-surface: "#103235"
  report-surface-dark: "#0b1726"
  orbit-blue: "#76dfff"
  orbit-iris: "#dbb4ff"
  orbit-mint: "#62f2c3"
  dial-ink: "#131e36"
  dial-ink-dark: "#f5f8ff"
  dial-muted: "#415069"
  dial-muted-dark: "#c1cce2"
  dial-metal: "#425777"
  dial-metal-dark: "#c5d5f4"
  workspace: "#f7f8f4"
  workspace-dark: "#171d29"
  panel-base: "#f1f5f1"
  panel-base-dark: "#121b2a"
  dial-checkin: "#2585ff"
  dial-tasks: "#14bc97"
  dial-submissions: "#ff9038"
  dial-reading: "#9470ff"
  dial-gpu: "#658db8"
  dial-codex: "#10b8d4"
  glyph-outputs: "#ffb123"
  glyph-reports: "#12b995"
  glyph-assistant: "#5a94ff"
  glyph-settings: "#8695aa"
typography:
  ticket-title:
    fontFamily: "'Iowan Old Style', Georgia, 'Source Han Serif SC', 'Songti SC', SimSun, serif"
    fontSize: "clamp(1.22rem, 4cqi, 1.72rem)"
    fontWeight: 700
    lineHeight: 1.42
  title:
    fontFamily: "system-ui, 'Microsoft YaHei UI', 'PingFang SC', sans-serif"
    fontSize: "max(28px, 2rem)"
    fontWeight: 700
    lineHeight: 1.24
    letterSpacing: "-.022em"
  heading:
    fontSize: "max(17px, 1.22rem)"
    fontWeight: 600
    lineHeight: 1.4
  body:
    fontFamily: "system-ui, 'Microsoft YaHei UI', 'PingFang SC', sans-serif"
    fontSize: "max(14px, 1rem)"
    lineHeight: 1.5
  control:
    fontSize: "max(13px, .93rem)"
    fontWeight: 600
    lineHeight: 1.34
  caption:
    fontSize: "max(12px, .855rem)"
  publication-title:
    fontSize: "clamp(19px, 1.47rem, 27px)"
    fontWeight: 600
    lineHeight: 1.31
    letterSpacing: "-.018em"
  card-title:
    fontSize: "max(17px, 1.2rem)"
    fontWeight: 700
    lineHeight: 1.38
    letterSpacing: "-.012em"
  publication-journal:
    fontSize: "max(13px, .93rem)"
    fontWeight: 600
    lineHeight: 1.45
  publication-authors:
    fontSize: "max(13px, .93rem)"
    fontWeight: 400
    lineHeight: 1.5
  widget-title:
    fontSize: "20px"
    fontWeight: 600
    lineHeight: "27px"
  widget-body:
    fontSize: "16px"
    fontWeight: 400
    lineHeight: "24px"
  widget-caption:
    fontSize: "14px"
    fontWeight: 400
    lineHeight: "21px"
  goal-value:
    fontSize: "clamp(21px, 1.49rem, 27px)"
    fontWeight: 600
    lineHeight: 1.25
    letterSpacing: "-.015em"
  dial-label:
    fontSize: "17px"
    fontWeight: 600
    lineHeight: "23px"
  dial-status:
    fontSize: "13px"
    fontWeight: 500
    lineHeight: "18px"
  dial-time:
    fontSize: "36px"
    fontWeight: 500
    lineHeight: "44px"
    letterSpacing: "-.035em"
  publication-spine-year:
    fontSize: "max(14px, calc(var(--card-width) * .088))"
    fontWeight: 600
    lineHeight: 1.2
    letterSpacing: "-.02em"
  publication-spine-venue:
    fontSize: "max(11px, calc(var(--card-width) * .05))"
    fontWeight: 600
    lineHeight: 1.2
rounded:
  workspace-frame: "19px"
  dock-selection: "12px"
  report-goals: "20px"
  dial-option: "32px"
  fan-card: "clamp(9px, calc(var(--card-width) * .048), 17px)"
  dock-option: "13px"
  small: "7px"
  control: "10px"
  segment: "11px"
  segment-marker: "8px"
  group: "16px"
  sheet: "22px"
  pill: "999px"
  badge: "6px"
  widget-shell: "30px"
  widget-group: "17px"
  widget-control: "12px"
spacing:
  shell-edge: "10px"
  workspace-inset: "clamp(24px, 2.55vw, 44px)"
  panel-inset: "20px"
  section-gap: "20px"
  control-gap: "8px"
  widget-inset: "19px"
  widget-gap: "13px"
components:
  button-primary:
    backgroundColor: "{colors.accent}"
    textColor: "{colors.on-accent}"
    typography: "{typography.control}"
    rounded: "{rounded.pill}"
    padding: "7px 16px"
  button-primary-hover:
    backgroundColor: "{colors.accent-hover}"
  button-secondary:
    backgroundColor: "#73738416"
    textColor: "{colors.text-primary}"
    typography: "{typography.control}"
    rounded: "{rounded.control}"
    padding: "7px 14px"
  button-ghost:
    backgroundColor: "transparent"
    textColor: "{colors.text-secondary}"
    typography: "{typography.control}"
    rounded: "{rounded.control}"
    padding: "7px 14px"
  button-danger:
    backgroundColor: "{colors.danger-subtle}"
    textColor: "{colors.danger}"
    typography: "{typography.control}"
    rounded: "{rounded.control}"
    padding: "7px 14px"
  search:
    backgroundColor: "#73738414"
    textColor: "{colors.text-primary}"
    rounded: "{rounded.control}"
    padding: "0 11px"
  navigation-selected:
    backgroundColor: "{colors.selection}"
    textColor: "{colors.selection-ink}"
    rounded: "{rounded.segment}"
    padding: "7px 11px"
  dock-selection:
    backgroundColor: "#ffffff"
    textColor: "{colors.selection-ink}"
    rounded: "{rounded.dock-selection}"
  dock-selection-dark:
    backgroundColor: "#424249"
    textColor: "{colors.selection-ink-dark}"
  report-goals:
    textColor: "#fafeff"
    rounded: "{rounded.report-goals}"
    padding: "14px clamp(20px, 2.25cqi, 36px)"
  dock-option:
    backgroundColor: "{colors.surface-secondary}"
    textColor: "{colors.text-muted}"
    rounded: "{rounded.dock-option}"
    padding: "12px 4px"
  dock-option-visible:
    backgroundColor: "{colors.accent-soft}"
    textColor: "{colors.selection-ink}"
  workspace-menu:
    width: "min(390px, 80vw)"
    padding: "21px"
    rounded: "{rounded.sheet}"
  rail-folded:
    width: "54px"
    height: "108px"
  rail-dial:
    width: "348px"
    height: "696px"
    textColor: "{colors.dial-ink}"
  dial-option:
    width: "186px"
    height: "64px"
    rounded: "{rounded.dial-option}"
    padding: "8px 9px 8px 8px"
    typography: "{typography.dial-label}"
  dial-lens:
    width: "256px"
    height: "64px"
    rounded: "{rounded.dial-option}"
    textColor: "{colors.dial-muted}"
    padding: "0 20px 0 0"
  fan-card:
    rounded: "{rounded.fan-card}"
    padding: "0"
  fan-page:
    width: "100%"
    height: "100%"
    padding: "0"
    backgroundColor: "#ffffff"
  segment:
    backgroundColor: "#74748721"
    rounded: "{rounded.segment}"
    padding: "3px"
  publication-grade:
    backgroundColor: "{colors.accent-soft}"
    textColor: "{colors.selection-ink}"
    typography: "{typography.caption}"
    rounded: "{rounded.badge}"
    padding: "3px 7px"
  task-list:
    backgroundColor: "{colors.surface-solid}"
    rounded: "{rounded.group}"
    padding: "3px 6px"
  publication-fan:
    textColor: "{colors.text-primary}"
    typography: "{typography.publication-title}"
    width: "100%"
---

# Design System: PhD 科研工作台 v0.13.0

## Overview

**Creative North Star: "研究者的书桌"**

研究者打开工作台就能看到今天的日期、待办和完成进度。标题栏、可折叠的左侧目录与固定底栏共用连续背景。七个工作区在同一张内嵌画布中切换。任务、文献和投稿使用磨砂表面与细分隔线，便于反复浏览。

[投稿界面预览](docs/workbench-ui/v0.13.0/preview.html)展示稿件列表、进度、审稿意见、识别核对和手机回传。[小研与专注卡交互预览](docs/workbench-ui/v0.12.0/preview.html)复用工作台里的交互组件，展示桌面和手机的日间与夜间布局。[文献与成果交互预览](docs/workbench-ui/v0.9.5/preview.html)展示轮播、文献介绍、阅读器和七份成果插画。其他页面可参阅 [七个工作区预览](docs/workbench-ui/v0.9.4/preview.html)。

科研成果默认以三张等大的海报沿同一圆弧展开，可切换为等比显示的 PDF 首页。当前论文的完整题名与引文在下方水平排版。进入阅读器后，PDF 保留原始字形、色彩和独立缩放。研究报表把任务、阅读和打卡进度放在三条同心环上。桌面便签通过半圆刻度盘切换，详细尺寸和窗口行为见 [桌面便签与阅读面板](DESIGN-desktop-widget.md)。

**Key Characteristics:**

- 标题、工具栏和正文沿同一条左边线排列。
- 日间墨青、夜间亮蓝标出主要操作与当前选择，文字和图标同时说明状态。
- 底栏是一整块磨砂托盘。选中底片沿切换方向短暂伸展，按键位置固定。
- 扇形成果集支持指针、触控板和键盘，选中的论文始终有独立的文字说明。

## Colors

日光白使用纯白，极夜黑使用纯黑。光集中于用户刚刚选择的对象、指针附近的按钮边缘和已完成的进度。外观可跟随系统。旧背景标识按当前明暗模式呈现。主窗口、原生标题栏和桌面便签共用 `src/shared/palette.ts`，分隔线、填充和焦点色取自 `src/renderer/styles/system-tokens.css`。

### Primary

日间主要操作使用墨青底与白字，夜间使用亮蓝底与深蓝字。当前日期用同一主色标出。侧栏标题保留文字，导航保留操作图标。日间底栏的常态图标用石墨色，选中或悬停时显示工作区专色。

### Secondary

**绿色**标记完成或可用，**橙色**提示期限与待关注状态，**红色**标记逾期、错误和破坏性操作。进度环使用单独的图形色，旁边同时给出数字。项目色用于小圆点与标签，文献批注保留各自的分类色。

周期目标区在日间使用深青底，夜间使用深蓝底。蓝、紫、薄荷绿分别对应任务、阅读与打卡，指标图标、完成率与趋势柱沿用对应颜色。桌面表盘的选中行轻染当前便签的图标色，文字仍使用高对比度的前景色。

### Neutral

正文、次级信息、提示文字分别使用三级文字色。输入区与悬停行用淡填充，组内条目用细线分开。普通文字与占位文字的对比度目标为 4.5∶1，大字为 3∶1。半透明区域按实际叠加后的颜色判断。

**The Semantic Action Rule.** 操作和状态沿用固定的语义色。成果封面的配色与线条用于区分相邻论文，分区和荣誉单独标明。

## Typography

主窗口与便签共用系统界面字体，中文依次回退到 Microsoft YaHei UI 和 PingFang SC。工作台默认字号为 14 px，可选 13、14、16、18 px。控件和正文按根字号缩放，各自保留最小字号。日期、计数与进度使用等宽数字。

### Hierarchy

- **页面与分组**使用 700 和 600 两档字重。选择 18 px 时，页标题改用 1.84rem，给同行操作留出空间。
- **任务与控件**以中等字重突出任务名称，日期、项目与数量退至次级。普通按钮与选中分段用 600 字重。
- **论文题名**在扇形展示区下方居中，最大行宽 975 px，长词允许换行。平铺卡片内的题名左对齐，作者、刊名各用独立的字号和行高。
- **报表数值**以 600 字重显示完成量，单位和目标使用较小字号，百分比与对应进度环同色。
- **桌面面板**按固定逻辑像素排版，标题、正文与辅助信息跟随窗口整体缩放。表盘标签和实时摘要分两行排列。

**The Paper and Ink Rule.** PDF 正文使用原始排版，封面等比完整显示，界面字号与明暗模式只改变周边控件。

## Layout

标题栏高 44 px，左侧目录宽 `clamp(236px,18vw,272px)`。主画布在标题栏下方，右侧距窗口边缘 10 px。折叠目录后，画布向左扩展，左右两侧各留 10 px。固定底栏位于画布下方，默认显示七个工作区。可见项等宽居中。开启自动隐藏后，窗口底边保留 12 px 触发区，唤出时导航浮在画布上方。全部隐藏后，底栏和触发区一起让出空间，画布下沿保留 10 px 边距。

默认密度下，面板内边距和分组间距相同。窗口宽度不超过 1210 px 或高度不超过 760 px 时，工作区边距收为 22 px，面板内边距与分组间距收为 16 px。紧凑模式独立使用 `clamp(20px,2vw,32px)`、15 px 和 14 px。工具栏根据容器剩余宽度换行。

桌面便签收起时只露出半径 54 px 的小半圆。表盘以屏幕右缘的同一圆心向左展开。一至三项时半径 300 px，四至六项时半径 348 px。高度不足时上下各预留 18 px，再等比缩放整个半圆。功能面板以 500 × 800 逻辑像素为基准，页头和底部操作栏固定，中间内容独立滚动。

手机便签在系统安全区内分两行布局，上方正文独立滚动，下方为五项导航。编辑页面的标题和表单也分区显示。按钮保留完整文字，同行空间不足时将说明移至下一行。

**The Shared Inset Rule.** 同一工作区的标题、工具栏和正文共用工作区边距，侧栏收起或密度改变时同步移动。

## Elevation & Depth

主画布通过一次 `blur(22px)` 柔化背景。内容组共用画布下的模糊层，用半透明底、细光边和接触阴影建立层次。日间固定底栏使用本地 SVG 位移贴图，折射只作用于玻璃边缘下方的背景。自动隐藏的底栏浮出时加深底色并柔化后方内容。菜单与弹窗采用磨砂层。降低透明度或提高对比度时，导航和分组恢复实色。 玻璃材质、描边与活动控件的局部高光由 `src/interface/prism.css` 和 `control-light.ts` 共用。

鼠标移动时只保留一处局部柔光和一道边缘反射。滚动、键盘输入或窗口失焦时收起。任务输入与助手编辑区聚焦后边缘短暂亮起一次。减少动效时关闭跟光和流光，控件直接呈现目标状态。

### Shadow Vocabulary

- **分组与控件**分别使用 `--elevation-panel` 和 `--elevation-control`。前者承托一组内容，后者用于选中的分段、固定底栏的选中底板和翻篇按钮。
- **浮动导航、菜单与弹窗**依次使用 `--elevation-glass`、`--elevation-popover`、`--elevation-modal`。弹窗遮罩单独处理背景，正文保持清晰。
- **成果封面**沿圆弧保持同一尺寸。当前海报落稳后在画布上留下浅淡的色彩反射，PDF 首页保留白底与原始比例。

**The Clear Content Rule.** 透明度只调整承载内容的表面，正文、图标和 PDF 保持清晰。

## Shapes

主画布圆角为 19 px，左侧目录与固定底栏都没有独立外框。固定底栏的选中底板圆角为 12 px。普通控件、内容组与弹窗分别用 10、16、22 px 圆角。主按钮和浮动导航两端全圆，勾选框与翻篇按钮为圆形。分段容器内缩 3 px，选中底板圆角随之从 11 px 减至 8 px。便签外壳、分组、控件依次用 30、17、12 px 圆角。

## Components

### 操作与输入

主按钮用于提交或新增。次要按钮使用中性浅底，轻操作默认透明，删除等操作使用浅红底与红字。悬停改变填充，按下时缩至 97%，禁用按钮的不透明度为 48%。普通控件的键盘焦点为 2 px 外框，搜索框聚焦时切换到实色底，校验失败的字段用红色边线并显示原因。全局搜索框固定在窗口上方，结果向下展开，沿用来源工作区的图标，并突出题名或辅助信息里的匹配词。

### 导航与分段选择

侧栏把图标、名称与右对齐计数放在同一行。切换分段、报表分类、设置或工作区时，选中底板按距离在 186 至 270 毫秒内滑到新位置。悬停底栏时只抬升图标，文字与点击区域保持原位。切页时旧内容用 90 毫秒淡出，新内容沿切换方向轻移 17 px，在 265 毫秒内就位。退出中的页面停止响应。桌面面板切换时旧内容淡出 84 毫秒，新内容进入 230 毫秒。

设置中的「底部导航栏」为七个工作区分别提供显隐开关，允许隐藏任意 0 至 7 项。修改立即生效并保存，可见项按原顺序重新居中。设置容器宽度不超过 760 px 时，开关从七列改排四列。

隐藏任一页面后，标题栏出现「所有页面」。列表用对勾标示当前位置，用「底栏已隐藏」标示隐藏项。直接打开页面保留原有显隐偏好。选择「自定义底部导航栏」可返回设置，逐项恢复或点击「全部显示」。

### 研究计划

「今日计划」页头使用本地日间、夜间两张玻璃花景。保留完整的白色或黑色阅读区域，花景只透过页头、手机日历、打卡、便签和小研的空白对话页。开启减少透明度或高对比度时收起花景。底部导航切换后，选中项边缘有一次 820 毫秒的流光。减少动态效果时直接定位。

点阵时钟与时间尺按本机时区显示。色块长度来自当天的任务起止时间，重叠的任务分行，已完成的任务加斜纹。悬停或键盘聚焦可查时间和标题，点击打开任务详情。

「专注卡」居中显示一张可操作的纸卡，左右露出相邻卡片。卡面沿用项目色，标题用衬线字，底部沿虚线分出详情和完成按钮。默认定位到正在进行的任务，没有时先显示待办。可横滑、点侧卡或使用方向键翻页。桌面高度不超过 820 px 且卡组宽度达到 605 px 时，翻页按钮移到卡片两侧。手机进入专注卡时收起英语入口，返回列表后恢复。卡片内的横滑只翻页。

快速录入框将任务、项目、日期与添加按钮排在一起，容器宽度不超过 756 px 时分行。任务列表用 21 px 圆形勾选框，命中范围向外延伸 5 px。勾选后显示对勾，全部完成时进度环变绿。日期选择支持方向键移动、回车确认。

小研下方的星标和进度环使用同一份今日完成比例。勾选保存后，屏幕内后续任务上移补位，键盘焦点跟随仍可操作的任务。项目卡片采用正面纸张，项目色图钉位于纸张上沿中央。纸纹和投影位于文字下层，钉帽的高光与纸角的投影都以左上角为光源。标题下方的进度条在 14 项以内每项一格，更多任务使用连续进度。侧栏日期下方最多显示三种项目色，悬停或聚焦可预览前三项未完成安排。

周日历和手机日期条用蓝色标明选中的日期。周日历点日期进入日视图，日视图点日期回到该周。时间块保留项目色侧边，标题用主文字色。

### 安卓科研便签

[科研便签 0.8.0](docs/workbench-ui/v0.12.0/preview.html) 使用右上角的「更新」按钮手动收发修改，标题下显示更新状态。横滑页面切换主功能，日历格内保留翻周、翻月手势。日期条可展开为周一开头的月历。日程以时间为序，任务卡片上的勾选区与编辑区分开。历史打卡按天显示时长，跨午夜的时段在两天中都能打开。出差和请假用文字区分，周、月目标随区间变化。「津贴」的两个分栏分别展示家教收支和科研津贴。家教月历在日期下方用绿色加号和红色减号标识净额，选中的蓝边保留金额颜色，虚线标记尚未确认的推定值。科研津贴用十二个月的柱图选择到账月份。页面、表单和系统栏跟随设备深浅外观。

英语学习的日程入口显示当日已学词数与目标，不计入研究任务总数。日间以墨青书封表示新词，蓝色书封表示考试。夜间降低纸面亮度，沿用相同排版。电脑左侧为词卡、右侧为选项，手机依次显示题干、四个选项和下一题按钮。词义可通过词性及搭配区分，答题反馈使用勾、叉和颜色共同表达。考试每个义项有三个圆点，答对后逐一填入勾。撤销提示独占一行。

手机投稿按进度分组，收起时显示期刊、标题、最新状态、已投天数和返修期限。展开后显示完整标题、稿号和竖向时间线，从首次投稿开始，也可将最新状态置顶。最新节点用主题色圆点和「当前」或「最终」标记，时间用等宽数字。显示各次状态之间的天数。点击节点修改日期与文字。「同步期刊」优先读取支持的手机页面。需要电脑处理时，手机展示请求、核对和接收的当前步骤。日程用同一条 24 小时时间尺展示当天安排。资源页沿用津贴页的双栏切换控件，顶部分别为 GPU 和 Codex。横滑先切换当前分栏，到边界时再切换底部页面。

### 小研与动态反馈

七个工作区共用小研按钮。图标在标题和操作之间独立占位，「小研 AI」的新对话页将它放在轨道中央。指针靠近时眼睛随之转动，点按或用空格、回车触发一次回应。横向拖动时只有图标偏移，松开后回到原位。气泡只在主动互动后出现，约两秒自动消失。小研不播放声音，研究计划中的玻璃球偶尔眨眼。

研究计划页的眼睛在整个窗口内追随鼠标，球面反光稍后跟上，打卡便签保留远山与天文台。文献库翻书，成果页展开海报，投稿页的纸飞机在手边绕行，报表页的柱子按节奏跳动，小研对话页点亮星星，设置页转动齿轮。减少动效时使用静态表情和短句，不做追踪、位移或回弹。

连点工作区页头、桌面便签面板或已登录手机里的小研三下可以打开对话。换页、拖动和失焦会结束计数。手机对话覆盖当前页面，返回后保留原来的编辑或学习进度。手机也能从「同步与账号」进入对话。

### 研究报表

周期目标区左侧的三条同心环由外向内依次表示完成任务、读完论文和打卡时长。右侧按相同顺序显示完成量、完成率与目标。悬停轨道或指标、聚焦周期选择器时，环心显示该项图标和完成率，右侧对应标题同步高亮。超过目标后进度环保持满圈，数字显示实际完成率。无有效目标时使用虚线轨道，环心显示指标名称，右侧说明目标未设置或待计算。

每行独立选择周、月与日期。切换某一项只更新该项的进度环、数字与逐日点阵，其他目标、两张日历和津贴年份保持不变。每列点阵表示一天，悬停可查看数值。进度在 4% 到 96% 之间时，弧尾的白色端点跟随进度，查看对应指标时变亮。报表容器宽度达到 1060 px 时显示点阵，不超过 1040 px 时收紧三环区，不超过 850 px 时将完成量和目标分行显示。

科研活动日历可切换阅读和任务，研究打卡另有日历。两者都以五档色阶配合数值显示实际强度，日期标记沿用「法」「休」「班」。主色圆底标记今天，2 px 内描边标记选中日。方向键只移动焦点，回车、空格或点击更新当天明细。所选年份没有津贴记录时给出说明，同时保留月份的悬停和键盘提示。宽屏将记录排在日历右侧，容器宽度不超过 1040 px 时移至下方。

### 文献阅读与投稿

文献卡片沿水平书架排布，只挂载中心和两侧各三篇以内的论文。相邻卡片缩小并向内透视，拖动到边缘时阻力逐渐增加，松开后吸附居中。按钮留在固定位置。卡片与平铺的封面先打开介绍，列表的阅读按钮仍可直接打开正文。

介绍沿用检查过的 PDF 首页，封套滑开，完整标题、作者、摘要和笔记在右栏排版。缺少正式摘要时仅显示明确标注的原文节选。正文与译文沿用各自的阅读位置。正文首帧准备好后从左页放大，退出时纸页收回，工具栏保持原字号。减少动效时直接切换。

文献保留原文和译文入口、阅读位置和批注分类。中英摘要将状态与底部操作放在滚动正文之外。重新翻译失败时保留已有译文，显示具体原因、AI 设置和重试入口。

投稿区左侧按进度、状态和期限组织稿件，详情依次显示论文识别信息、返修期限、投稿历程、审稿意见和关联资料。列表与看板共享筛选、搜索和选中稿件。时间线保留纸飞机和相邻日期间隔，审稿意见按审稿人分组显示完成数和回复入口。更新投稿时分开编辑基本资料、投稿进度和审稿意见。

整页识别使用独立窗口，网页上方固定网址和识别操作。核对页左侧填写稿件信息，右侧逐行列出进度、日期及同日排序操作。保存与取消固定在底部，多篇稿件先选稿。

文献题签展示封面入口对应的版本与续读位置。最远页与续读页不同才单独标出。卡片和列表互换时，优先保留视口上方的论文。月历预览与文献题签在鼠标停留 280 毫秒或键盘聚焦 120 毫秒后出现，不抢焦点。投稿相邻记录之间标出间隔天数，纸飞机随查看位置移动。实际最新阶段始终加粗，跨行时飞机直接在目标行出现。

### 科研成果

「扇形」默认使用 3∶4 成果海报。中央海报直立，两侧各有一张完整海报，绕同一圆心分别转动 20°。相邻中心横向间距约为 1.40 个卡宽，高差约为 0.25 个卡宽。海报宽度随工作区和窗口高度调整，最大 404 px，小窗口配大字号时最小 130 px。首次进入时从中央一叠展开，筛选和切换平铺时保持选择，减少动效时直接展开。

[七幅插画](docs/workbench-ui/v0.9.5/cover-art.md)使用独立场景。按 DOI 优先、空缺时按完整题名匹配，排序和筛选不影响归属。封面使用短标题和中文主题，期刊、作者、年份来自题录。其他作品沿用八种几何图案。下方独立显示完整题名、作者、期刊或会议、时间、分区和荣誉。分区标签用浅蓝底，荣誉用暖色底。选择「PDF 首页」后，已有论文等比显示首页，缺少预览的成果沿用海报。只加载当前及相邻论文的首页。

- 点击相邻封面、左右按钮或页点切换论文。横向拖动、触控板横滑、Shift 加滚轮与卡面上的滚轮刻度也可切换。松手后按速度吸附到目标位置，卡片间的空白和连续的触控板纵向滚动留给页面。点击中央封面、下方题名或平铺卡片，从触发位置打开详情。
- 焦点在扇形展示区内时，左右键逐篇选择，Home 和 End 跳到首篇和末篇。封面中只有当前项进入 Tab 顺序。切换时更新 `aria-current`，原封面上的键盘焦点跟随当前项，引文区通过 `aria-live="polite"` 读出变更。
- 单篇隐藏翻页控件，两篇时边界按钮禁用，三篇起循环选择。两至十一篇显示页点，选中项拉长为短线，各页点击范围固定。超过十一篇时显示可拖动的刻度尺、当前位置与总数，滑动时直接定位到目标论文。
- 平铺模式左侧显示完整封面，右侧题名最多四行，作者单行省略。全宽刊名最多两行，底部保留年份、分区和荣誉。容器达到 920 px 时排两列，达到 1460 px 时排三列。索引保留逐篇查看和编辑入口。

专属插画从实际封面的位置移向左页，资料在右侧出现。若有 PDF 可切换插画和真实首页。普通作品使用原有翻页动效。关闭时先收起资料，保留当前论文，焦点回到触发控件。进入阅读或编辑时，焦点跟随新界面。

### 小研 AI 与设置

小研位于三条轨道中央。五个固定点击区分别用于梳理文献、推敲论点、设计实验、准备组会和拆解任务。轨道光点绕行，图标只在原位轻动。选中图标在空输入框里填入可编辑的提问或计划。已有草稿时图标停用。首条消息出现后让出开场空间，回复中的状态光沿输入框边缘移动。减少动效时保留图标和状态文字。

桌面「研究对话」和「安排计划」共用光球和页头分段控件，分别保留输入草稿。对话按角色分行，小研头像旁标明名字，输入框旁提供模型与推理程度选择。手机底部固定输入框，等待电脑、思考和回复进度出现在小研旁边。设置按类别分组，窄容器将标签和控件改为上下排列。

### 桌面便签表盘

收起时，右侧小半圆用彩色短刻度标出可见便签，中心四格按钮打开工作台。右键可管理打卡、任务、投稿、阅读、GPU 和 Codex 额度六个入口的顺序与显隐。全部隐藏后保留工作台入口。启用论文阅读时，可把 PDF 拖到小半圆或展开后的阅读入口。收到翻译百分比后，收起状态仍在四格按钮下方显示进度。提醒在半圆左侧独立排列，轮廓外的透明区域允许操作桌面。

悬停 100 毫秒后，表盘在 355 毫秒内同心展开。图标中心沿半径 282 px 的弧线移动，紧凑布局使用 238 px。各入口与外沿刻度每步转动 18°，文字始终水平。选中底板固定在中线，序号与可见总数在底板右侧，时间与日期位于盘面上方。收起时，稍长的彩色刻度标明上次选择。管理页的小表盘按设置顺序预览可见便签。

- 滚轮和方向键可唤出表盘并切换选项。触控板细小移动累积后换项，拖转时按松手角速度吸附。单格过渡约 300 毫秒，可中途反向。两项时停在边界，三项起循环。
- Home 和 End 沿最近路径跳到首末项。键盘焦点框固定在中线，转动时只显示两端，让文字通过。按回车或空格打开所选项。悬停不会移走其他窗口的焦点。
- 点击选中行的任意位置（含序号），或直接点击弧线上的便签打开。右侧四格按钮始终进入工作台，展开时显示「工作台」文字。
- 移出后等待 170 毫秒，再用 235 毫秒收起。Escape 可直接收起表盘，盘内的键盘焦点回到四格按钮。

打卡与 Codex 额度面板以刻度环、端点和数字显示进度。打卡用蓝色表示本周、绿色表示本月。额度面板用绿色表示 5 小时余额，蓝色表示本周余额，分别显示重置时间。

### 减少动态效果

「设置 → 外观与显示 → 界面动效」默认跟随系统，也可在本机指定完整动效或减少动效。选择减少动效时，导航和工作区直接切换，成果封面与表盘直接定位。详情跳过翻页与位移，进度环和日历直接显示结果。插画保留静态内容，选中底色、焦点轮廓、即时摘要与键盘操作继续生效。选择完整动效时，主窗口、便签和转盘使用同一套时序，不改动 Windows 设置。

## Do's and Don'ts

### Do:

- **Do** 保留字号、密度、侧栏、底部导航和明暗模式偏好。
- **Do** 在小窗口和 18 px 字号下保留完整操作路径，让长内容在正文区滚动。
- **Do** 在减少动态效果时直接显示选中结果，保留焦点和操作反馈。
- **Do** 用真实数据更新进度，服务未连接或数据缺失时显示当前状态。

### Don't:

- **Don't** 给每条任务单独加投影，或按投稿阶段给整张卡片染色。
- **Don't** 对 PDF 正文应用界面滤镜，或裁切、拉伸论文封面。
- **Don't** 在 PDF 首页外叠加装饰框，或让下方题名和引文随相邻封面旋转。
- **Don't** 让横向切换手势截获普通纵向滚动，或将拖动设为唯一的选择方式。
