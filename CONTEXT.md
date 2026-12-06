# douban-plus

Userscript that enhances Douban pages with richer metadata, ratings (IMDb, Metacritic, Rotten Tomatoes), streaming availability, cast info, and a tight Apple TV-inspired layout. It ships eight page modules — movie home, subject, personage, people, all-photos gallery, celebrities, short-comment overview, and review/critique overview — each with its own route mount, plus two cross-page domain modules for review reading and photo reading.

## Language

> Terminology is the project's ubiquitous language: use these terms verbatim in code, tests, issues, and specs. Each entry's `_Avoid_` lists synonyms that mean something different — do not drift to them.

### 作品标记

**作品标记**: 登录用户对当前作品作出的“想看”“在看”或“看过”状态，以及随状态提交或移除的评分、标签、短评和可见性。_Avoid_: 兴趣表单、原生按钮代理

**私密作品标记**: 仅标记者本人可见的作品标记；在增强标记界面中，私密标记不能发布到豆瓣动态。_Avoid_: 未分享作品、隐藏条目

**发布到豆瓣动态**: 将一条公开作品标记同步为自己的豆瓣动态；它仅适用于公开标记，且与第三方平台同步无关。_Avoid_: 第三方同步、隐私开关

**我的标签**: 标记者已有的标签库，用于在编辑作品标记时提供可选建议；它不等同于当前作品已经使用的标签。_Avoid_: 热门标签、当前作品标签

**作品标签**: 标记者赋予当前作品的零个或多个自由文本标签；同一标签可同时属于“我的标签”库。_Avoid_: 作品分类、热门标签

**热门标签**: 豆瓣针对当前作品给出的可选标签建议；它可以为空，且不属于标记者的“我的标签”库。_Avoid_: 我的标签、当前作品标签

### 页面结构与导航

**页面分区**: 详情页中可独立导航的一组相关内容，同时拥有导航标签和页面标题；两者表达同一内容类别，但允许信息密度不同。

**导航标签**: Sticky nav 中指向页面分区的紧凑类别名称，可以省略“热门”“作品”“详细”等范围修饰词，但必须保留“同”等关系词以及“影评 / 剧评”等类型差异。 _Avoid_: 行动提示、营销文案、与页面标题语义不同的别名

**Sticky nav 可见性策略**: 增强页面顶部导航的显示策略；“自动显示”根据页面阅读位置出现，“始终显示”从页面打开起保持可见。两者不改变导航标签及页面分区内容，并在所有提供 Sticky nav 的增强页面使用同一偏好。 _Avoid_: 固定导航栏（位置属性）、导航标签（内容名称）、显示阈值（实现细节）

**页面标题**: 页面分区内容上方的描述性标题，可以在对应导航标签上增加“热门”“详细”“作品”等范围修饰词。 _Avoid_: 为追求逐字一致而牺牲上下文

**页面画幅轨线**: 所有增强页面模块与 **Sticky nav** 共享的最大内容宽度与水平内边距基准，保证顶栏、页头、子页页头与各 **页面分区** 在任意视口宽度下沿同一对左右边线对齐。 _Avoid_: 模块私设页宽、把水平内边距与最大宽度拆到父子两层导致内文跳宽、顶栏贴满超宽屏边缘

**子页页头**: 作品图集、演职员、短评和影评总览页顶部紧凑建立作品身份的页头区域，由顶部工具栏（左侧 **返回作品入口** 与可选右侧原生动作入口）、类别眉题（Kicker）、作品主标题与页面可选索引组成；它不使用海报背景，且四页保持一致的首屏起始高度与字阶节奏。 _Avoid_: 四页各自悬殊的顶部留白、缩小版作品海报 Hero、各子页返回入口形态不一

**返回作品入口**: **子页页头** 左上方的「← 返回作品」胶囊链接，在当前标签页打开同一作品的详情页。 _Avoid_: 浏览器历史后退、在新标签查看作品详情、无边界纯文本返回链接

**全站搜索**: 增强页面 Sticky Nav 共用的放大镜入口，打开居中的搜索弹窗。点击放大镜或按 / 聚焦，↑ / ↓ 选择影视直达条目，联想默认选中首项，Enter 打开所选条目，无可见候选时提交全站搜索。输入框内的放大镜始终在当前标签页打开豆瓣原生「全部」搜索结果，Escape 先收起联想，再关闭搜索。

**影视直达**: 全站搜索展开时显示的最多五项影视作品及影人联想。选中的条目在原位展开，按需读取豆瓣详情提供评分、简介与主创或代表作，条目详情不可用时仍保留直达入口。联想为空、加载中或不可用时仍能提交全站搜索。

### 影视剧海报与视觉表面

**海报评分徽标**: 电影首页、详情页相关推荐与系列、人物页作品选与时间线上的豆瓣评分标记。所有模块沿用人物页「作品选」的右上角胶囊样式，以白色数字显示一位小数；无有效评分时不显示徽标。_Avoid_: 模块各自决定位置或颜色、金色海报评分、缺失评分占位文案

**作品封面内描边**: 全站影视剧海报与剧照缩略图边缘的细微半透明白色内侧轮廓，用于在深色背景上清晰界定暗调封面的物理边界。 _Avoid_: 深色海报直接融入黑色页面背景、带色彩倾向的描边、内外双重叠加边框

### 豆瓣电影首页

**豆瓣电影首页**: 豆瓣 `movie.douban.com/` 上汇集热映、榜单、片单和影评的影视浏览入口，也提供影视作品和影人的搜索。 _Avoid_: 豆瓣站点首页、作品详情页、选电影页、选剧集页、排行榜页

**电影首页内容**: 豆瓣电影首页提供的正在热映及选座购票入口、热门推荐、一周口碑榜、热门片单、热门影评、电影导航、年度专题和评分说明。 _Avoid_: 合作联系、关注我们

**首页挂载保护**: 只有当前原生首页的条目和有效入口完成提取校验，且用户尚未在原生搜索框输入时，才切换到增强首页。 _Avoid_: 先隐藏原页再提取、把提取失败当作空区块

**热映分页**: 在豆瓣电影首页按豆瓣顺序每五部一组（桌面五列）浏览全部热映作品的方式，由用户手动切换组别。组号存于当前首页历史条目，从作品详情或搜索结果返回首页时恢复原组号。 _Avoid_: 自动轮播、无限滚动、全部正在热映入口

### 详情页内容

**登录可读编辑元信息**: 仅在登录后的 Douban 条目编辑页可读取、但不要求当前用户拥有编辑权限的作品资料字段。_Avoid_: 编辑者专属资料、公开详情元信息

**观看平台**: 提供当前作品观看入口的第三方视频服务商，例如爱奇艺、腾讯视频或 Netflix。 _Avoid_: 播放源、在哪儿看、播放平台

**已解析评论**: 保留原始短评字段、并带有已解析头像的短评呈现数据；页面分区与短评弹窗只消费该结果。 _Avoid_: 可变原始短评

**首播平台**: 作品首次或预定首次发布的电视台或流媒体服务商，例如 Apple TV+、CBS、CCTV、FOX、FX、Showtime；不承诺该服务商拥有永久或排他的播放权。_Avoid_: 观看平台、制片公司

**烂番茄评分对象**: 烂番茄评分所归属的具体电影、整部剧集或某一季；当前豆瓣作品与评分对象必须对应，单季评分不能由整剧或其他季评分替代。_Avoid_: 按同名视为同一作品、整剧评分代替单季评分

**烂番茄作品映射**: 由作品标识及必要的季身份确认当前豆瓣作品与烂番茄评分对象的对应关系；IMDb ID 优先用于定位，豆瓣 ID 用于辅助核验和补查，身份冲突或已弃用的对应关系不能用于展示评分。_Avoid_: 片名相同即匹配、搜索首条即匹配、IMDb 整剧 ID 等同于单季身份

**烂番茄双侧评分**: 同一评分对象的影评人百分比与观众百分比，两侧独立存在；仅有一侧时仍是可用评分，缺失侧与缺失评分人数均不表示零。_Avoid_: 两侧齐全才有评分、缺失分数记零、缺失人数记零

**烂番茄观众口径**: 烂番茄页面默认展示的“已验证观众”或“全部观众”评分群体，随观众百分比保留并可在来源详情中辨认。_Avoid_: 混用两种观众百分比、不注明口径的观众评分

**Metascore**: Metacritic 对专业影评汇总得到的 0–100 分评分，与观众投票形成的 User score 分开。_Avoid_: 观众评分、好评百分比、与 User score 混合的总分

**Meta 观众评分（User score）**: Metacritic 根据观众评分形成的 0–10 分评分；其评分票数与带文字的用户评论数是不同统计。_Avoid_: Metascore、好评百分比、用户文字评论数

**Meta 双侧评分**: 同一已确认电影、整剧或单季的 Metascore 与 User score，两侧保留各自量表并独立存在；任一有效侧可展示，缺分或缺人数不表示零。_Avoid_: 两侧齐全才有评分、统一换算后的混合分数、整剧观众分补单季

**IMDb 评分来源顺序**: 先读取 IMDb title 页或对应季页，并核验 title ID、作品类型、父剧集、季号和完整集数；电影/整剧读取 title rating，单季按逐集投票人数加权。页面不可用或结构无法验证时才尝试 GraphQL，仍不可用时才尝试带日期的 Wikidata 评分快照。Wikidata 快照必须来自唯一且类型匹配的作品映射、明确由 IMDb 评分并带用户评分人数与 IMDb 来源证据；单季快照必须对应当前季。评分卡不额外展示 Wikidata 日期文字。_Avoid_: API 明确无评分时以旧 Wikidata 快照覆盖、冲突标识下取首项、整剧评分补单季、使用不完整季列表、把 Wikidata 获取日当作评分日期

**烂番茄评分快照**: 在明确获取日期记录的、已确认评分对象的烂番茄评分及其观众口径；刷新失败时可以带日期继续呈现仍在保留期内的旧快照。_Avoid_: 把获取日期当作上游更新日期、把旧评分当作实时评分、复用未确认对象的旧分数

**外部评分获取结果**: 对某个已知豆瓣作品从指定评分来源获取评分的结论，区分取得评分、来源无评分、作品映射不足、评分对象冲突、请求失败与页面无法解析。_Avoid_: 把所有空值称为无评分、把请求失败称为作品不存在

**来源无评分**: 已确认评分页面属于当前评分对象，但该来源尚未给出有效分数。_Avoid_: 映射缺失、网络失败、解析失败

**评分获取诊断**: 用于解释一次外部评分获取结果的作品标识、评分来源、处理阶段及结论记录。_Avoid_: 作品评分本身、用户行为记录、源站无评分的证明

**来源季链接**: 已确认整剧的评分来源页面明确关联到具体季的链接；它表达该来源中的整剧与季对应关系，仍需与当前作品的季身份核对。_Avoid_: 按季号拼出的地址、整剧评分替代季评分、唯一一季必然等于整剧

**评分页面别名**: 指向同一评分对象的不同来源地址，地址变化不改变其作品及电影／整剧／季粒度。_Avoid_: 同站重定向必然同作品、canonical 自洽即证明原作品相同

**已核验评分快照**: 在明确获取日期保存的、已确认属于当前作品及评分对象的外部评分；评分对象身份的确认与该分数的新旧程度是两个不同判断。_Avoid_: 任意旧缓存、未确认对象的旧分数、获取日期等于源站更新日期

**固定评分样本**: 在明确采集时间保存的真实作品身份资料和评分页面片段，以及应当得到的评分获取结果；它用于核对同一种上游数据形态的处理是否正确。_Avoid_: 当前实时评分、总体覆盖率、仅凭片名编造的评分样例

**联网评分抽查**: 在检查当时读取指定作品的真实来源，核对评分获取链路是否仍然可用；因网络或源站访问限制未能完成的检查属于未验证。_Avoid_: 固定样本回归、未验证等于通过、未验证等于源站无评分

**影像**: 当前作品的视觉媒体集合，包括预告片、剧照、海报和壁纸。分区的「查看全部」打开 **影像抽屉**。 _Avoid_: 用“剧照”指代同时包含预告片的分区

**影像抽屉**: 作品详情页内浏览完整影像集合的四分类抽屉。静态图片按原比例排列，并按豆瓣的下一页链接继续加载。照片阅读器和预告片弹窗在抽屉上打开，关闭后保留当前分类、滚动位置及焦点。 _Avoid_: 图集总览页、预取完整图库、跳转原页

**影像卡片**: 影像轨中高度稳定、宽度由卡片进入轨道前已知的图片比例确定的视觉容器；静态剧照始终完整呈现，且图片加载不会改变已进入轨道的卡片几何尺寸。 _Avoid_: 固定比例剧照、加载后重排的卡片、额外遮幅颜色

**预告片卡片**: 影像轨中通往动态预告片的固定 16:9 播放入口；它与影像卡片共用轨道高度和间距，但不参与静态剧照的比例解析。 _Avoid_: 比例驱动预告片、剧照比例探测

**预告片回应**: 预告片弹窗下方展开的回应列表与发布入口，与照片回应共用 `shared/components/media-responses`；它只在当前弹窗上下文内读取对应豆瓣回应页。 _Avoid_: 影评回应、跳转豆瓣预告片页

**完整署名**: 当前作品详情信息中的完整导演、编剧或主演人员集合，包含豆瓣原生“更多...”控件后隐藏的条目；控件本身不属于署名。 _Avoid_: 更多链接、截断演职员表

**榜单标记**: 豆瓣可选的编辑榜单定位，由名次与原生榜单目的地组成，显示在 Hero 中但不承诺所有作品都有。 _Avoid_: 豆瓣榜单描述、推荐标签

### 人物页

**人物页**: 对豆瓣 `www.douban.com/personage/<id>/` 演职人员资料的独立增强页面；它提取并重新编排核心人物与作品数据，并提供豆瓣关注与添加到豆列操作。 _Avoid_: 原生人物页美化、人物页镜像

**人物 Hero**: 人物页的身份起点，组合肖像、姓名、关键资料与人物简介的三行摘要；简介可在 Hero 内展开，不重复建立单独的简介分区。 _Avoid_: 作品海报 Hero、重复的人物简介区

**人物页分区顺序**: 人物 Hero → 荣誉 → 近作 → 作品选 → 合作 → 图集。只呈现有内容的分区，已有原生“查看全部”入口的分区保留各自链接。 _Avoid_: 按原生 DOM 顺序复刻、为无数据分区保留空位

**人物页导航标签**: 固定导航与对应分区标题使用同一组名称“荣誉 / 近作 / 作品选 / 合作 / 图集”，顺序与当前页面呈现一致。 _Avoid_: 通用标签“作品”、与分区标题不同的别名

**人物页路由与挂载**: 脚本元数据覆盖 `www.douban.com/personage/*`，但只在规范人物主页 `/personage/<数字 ID>/`（允许尾随斜杠与查询参数）挂载；照片、全部作品等二级原生页保持原样。`subject` 与 `personage` 分别公开自己的挂载函数，顶层入口只做路径分发。每个模块仅在数据提取成功后创建增强根节点并隐藏原生 `#wrapper`；原生 DOM 随后仅作为数据源和“查看全部”出口。 _Avoid_: 在二级页重构、先隐藏原生页再尝试提取、跨页面共享挂载函数

**近作 / 作品选**: 人物页的两个作品预览分区。近作按年份组织豆瓣人物主页的近期作品与待上映作品，作品选呈现豆瓣按收藏人数选出的作品。 _Avoid_: 单一“作品”轨、完整影视履历

**合作**: 人物页位于作品选之后的署名分区，呈现当前主页已加载的常见合作者。它按共同作品数降序排列，同数时保留原生顺序。排名、肖像、姓名与准确共同作品数构成桌面两列、窄屏单列的署名表。姓名链接通往人物页，有原生共同作品链接时提供“查看共同作品”，有完整名单链接时提供“查看全部”。 _Avoid_: 合作者横向轨、完整名单抓取、关系图、节点与连线、选中态、点击即跳转、方向键空间导航、可拖拽画布、装饰性动态网络图

### 用户主页

**用户主页**: 对豆瓣 `www.douban.com/people/<数字 ID 或自定义域名>/` 成员主页根路径的独立增强页面（模块 `people`），与演职人员 **人物页** 严格区分；它按登录身份区分 **本人视角** 与 **访客视角**，提取并策展用户的身份资料、书影音游收藏、豆列、长评、日记、广播及社交档案，广播/相册/日记/豆列/设置等二级子页保持原生。 _Avoid_: 人物页、个人中心、原生主页镜像、二级子页重构

**本人视角 / 访客视角**: **用户主页** 根据当前登录用户是否为页面主人呈现的两种身份状态。本人视角提供签名档与个人简介就地编辑、快捷新建入口、广播删除、账号设置弹窗及（原生允许时的）留言板发布与删除；访客视角提供关注与关注分组、共同的喜好、发豆邮、加入黑名单/举报与广播点赞/转发/回应。 _Avoid_: 管理员模式、只读个人页、两套独立页面模块

**文化档案页头**: **用户主页** 顶部的策展式身份区域，由真实作品封面合成的克制氛围环境光幕（无真实封面时回退为微弱暗灰光晕）、圆形 **读者头像**、显示名与签名档、元数据、可展开的个人简介、右上角动作栏以及底部的 **文化体量铭牌带** 组成。 _Avoid_: 人物页 2:3 肖像页头、装饰性霓虹渐变、第二套横排子页 Tab 栏

**文化体量铭牌带**: **文化档案页头** 底部带暗黑金属高光唇边的等宽数字索引横条，呈现该用户的看过、读过、听过、玩过、豆列与被关注等非零规模，点击可直达对应 **页面分区** 或原生出口。 _Avoid_: 盒装仪表盘统计卡、装饰性假数据

**账号设置弹窗**: **本人视角** 的设置入口，提供账号与安全、黑名单管理、广播设置、隐私设置、豆邮设置、邮件提醒和页面布局七个分区。设置写入豆瓣原生账户；其中页面布局仅管理原生「我的豆瓣」的双栏模块。 _Avoid_: 跳转到设置页、脚本偏好、用原生排序改写增强页分区

**用户主页分区顺序**: 文化档案页头 → 共同的喜好（仅访客视角且存在时） → 实体陈列架（影视、书籍、音乐、游戏） → 豆列 → 评论与日记 → 广播 → 社交与档案（留言板与关注/小组/播客/应用/小站/同城等长尾附录）。不按豆瓣原生拖拽左右栏打乱秩序，只渲染有数据的分区，**Sticky nav** 为每个可见分区提供独立跳转，媒体分区的跳转标签与标题一致。 _Avoid_: 复刻用户拖拽顺序、为空模块保留占位大框、文绉绉的修饰性导航文案

**实体陈列架**: **用户主页** 呈现共同喜好与书影音游收藏的暗黑阳极氧化金属搁板体系。五类实体直接立于搁板基线上、标题展签落在搁板下方：电影为微透蓝光碟盒配右侧探出光盘，剧集为多碟典藏厚盒套装，音乐为 1:1 黑胶方套配探出黑胶唱盘，读书为 5:7 精装硬壳书配纸页厚度与书脊压痕，游戏为实体卡盒；各媒介内以状态切换控件浏览不同标记状态并保留原生「全部」出口。书籍与游戏按豆瓣主页的分组标签归档，只有数量与链接的状态直接链接到原列表。 _Avoid_: 木纹拟物书架、扁平同构海报网格、隐藏在单一一级 Tab 后的多媒介面板

**竖排书脊陈列**: 当影视、书籍、音乐或游戏模块位于豆瓣原生右栏（`.aside`）而缺少封面图时，**实体陈列架** 将其呈现为直接立在搁板上高低错落的竖排实体书脊（末本自然斜靠，悬停抽出）。游戏书脊的工具提示保留已有的双语名称。页面不向豆瓣后台并发抓图补封面。 _Avoid_: 后台批量爬虫补图、空白封面占位格

**无原生封面替补**: 当豆瓣原生条目的封面为豆瓣默认占位图（如 `movie_default_large.png`）或不可用时，在对应实体碟盒/书封内嵌入暗黑排版替补封套呈现作品名，避免白底默认占位图破坏深色画幅。 _Avoid_: 显示豆瓣默认白底灰图、裂图图标

**实体档案视觉语言**: **用户主页** 全页统一的暗黑实体材质体系，在严格复用全站设计 token、**Sticky nav**、**全站搜索** 与 **影评阅读模块** 的前提下，将书影音 **实体陈列架**、立于搁板的装订豆列档案夹、带迷你实体碟盒的影评册与手稿日记页、带垂直金属导轨的广播记录签条以及案头收纳托盘（留言板、关注与足迹）收敛为同一空间质感。 _Avoid_: 上半页实体陈列而下半页拼接扁平列表、脱离项目暗色 token 的花哨拟物

**用户主页挂载保护**: 仅当规范用户主页路径下的核心身份结构（`#db-usr-profile` 与 `#profile`）均可提取时，才创建增强根节点并隐藏原生 `#wrapper`；异常页、封禁页或二级子页保持豆瓣原生页面。 _Avoid_: 先隐藏原页再提取、在二级子页挂载

### 作品图集总览页

**作品图集总览页**: 豆瓣 `movie.douban.com/subject/<id>/all_photos` 上按剧照、海报和壁纸汇集当前作品图片的页面；它不包含各类型的分页列表，单张图片在同页的 **照片阅读器** 中打开，不建立独立详情页。 _Avoid_: 分类图片列表、图片详情页、作品详情页影像分区

**照片阅读器**: 作品图集总览页与人物页图集共用的全屏图片查看层，来自 `domains/photo-reader`；它提供预览到大图的加载、关闭、推荐与收藏，以及当前照片的 **照片回应** 面板，不负责在照片之间翻页。 _Avoid_: 跳转豆瓣图片详情页、每页各写一套 viewer、在阅读器内改写图片本体

**照片回应**: 照片阅读器与预告片弹窗共用的回应列表与发布入口；`shared/components/media-responses` 解析豆瓣原生回应页并提供发布原语，登录缺失时交给登录弹窗续接，提交成功后就地更新列表。 _Avoid_: 影评回应、另建评论后端

**图片上传弹窗**: 作品图集总览页和作品详情页「全部影像」抽屉中由「上传图片」打开的两步工作台。用户选择图片、查看上传进度并标注信息。客户端读取豆瓣的会话和原生表单，沿用豆瓣提交协议。加载失败时提供原生上传页入口。

**图集预览集**: 作品图集总览页已经渲染的剧照、海报和壁纸预览项；增强页只消费这一集合，不后台枚举分类页或加载完整图片库。为在替换原生页前稳定瀑布流卡片几何，运行时可以读取这批已提取预览项对应的比例保留图片尺寸；它不访问分类页、不扩充预览集，也不预取完整图集。 _Avoid_: 完整图集抓取、分类页枚举、完整图片库预加载、分类页镜像

**图集分类索引**: 作品图集总览页页头中带图片数量的分类导航，仅列出原生提供的分类，即使只有一组也可跳到本页对应的预览。当前位置由固定导航标示，分组的「查看全部」进入豆瓣原生分类列表。 _Avoid_: 原生分类列表入口、装饰性统计

**图集挂载保护**: 仅当作品图集总览页的标题、作品返回链接与至少一个图集分组均可提取时，才以增强页替代原生页面；任何提取缺失都会保留原生页面。 _Avoid_: 失败时的空白增强页、先隐藏后提取

### 短评总览页

**作品短评抽屉**：从作品详情页的短评分区打开，在原页面地址内逐页读取豆瓣「看过」短评。标题使用豆瓣提供的条数，评分筛选的计数与分布只描述已载入样本。热门沿用豆瓣的评分筛选，最新和好友在已载入的数据上筛选；搜索匹配作者和正文。

**作品影评抽屉**：从作品详情页打开，沿豆瓣影评目录原生分页和排序读取数据。三档筛选和搜索作用于已读取的影评，评分分布描述已载入样本，档位计数优先采用豆瓣提供的计数。展开阅读沿用影评阅读器，两处共用投票状态。

**作品短评总览页**: 豆瓣 `movie.douban.com/subject/<id>/comments` 上按观看状态、排序与评分筛选浏览当前作品短评的独立页面；它完整替代原生短评页，不是作品详情页短评分区的延伸。 _Avoid_: 详情页短评分区、单条短评页、影评列表

**原生短评写作出口**: 作品短评总览页中由豆瓣原页面承担写短评的入口；增强页保留这个出口，不制作短评编辑器。 _Avoid_: 增强短评编辑器、脚本写短评

**短评投票**: 作品短评总览页中对一条短评提交一次“有用”投票；使用共享豆瓣投票请求适配器，以明确响应更新票数和已投票状态，结果不明时不重发并提示刷新核对。 _Avoid_: 依赖被替换原生 DOM 上的事件处理器、重复提交、未确认成功的持久化状态

**短评共识刻度**: 作品短评总览页中在短评正文阅读边栏呈现的“有用”票数；它表达读者对一条短评的可见支持度，不等同于作品评分或作者星级。 _Avoid_: 作品评分、作者星级、点赞按钮装饰

**短评浏览轴**: 作品短评总览页中彼此独立的单选浏览维度：观看状态、排序和评分筛选。每条轴都保留豆瓣原生提供的选项与当前选择；原生未提供的观看状态不人为补齐，三者不可合并为同一个筛选器。 _Avoid_: 单一综合筛选器、九宫格筛选、伪造缺失状态

**短评页无刷新导航**: 在当前短评总览页内请求目标原生短评页、提取并替换阅读数据，同时同步规范 URL 与浏览器历史的导航方式；排序、评分筛选、观看状态和分页均属于这一方式，不能触发整页刷新。新数据成功后才写入历史；浏览器前进与后退同样无刷新地恢复对应结果。请求期间只显示局部、短暂的加载反馈；完成后滚动到短评阅读流顶部。 _Avoid_: 整页跳转、脚本私有筛选状态、无限滚动、遮挡全页的加载层

**短评静默切换**: 短评页无刷新导航的局部加载反馈：被触发的导航控件提供短促按压、即时高亮目标并暂时锁定浏览轴；短评流顶部显示 2px 进度细线，旧内容以 72% 不透明度保留，新结果以 160ms opacity cross-fade 替换。失败时恢复原选择。视觉上不使用 spinner、骨架屏或全页遮罩；辅助技术通过 `aria-live` 获得当前加载语义。 _Avoid_: 等待弹窗、旋转图标、逐条短评入场、长时动效

**短评导航失败**: 无刷新导航无法获得可提取结果时的恢复状态：保留当前短评、当前选择与 URL，结束加载态，并在短评流顶部显示可重试的行内提示；不刷新页面，也不回退为原生页。 _Avoid_: 清空阅读流、整页错误页、自动整页刷新、静默失败

**短评按需加载**: 短评总览页只在用户明确触发排序、评分、观看状态或分页导航后请求对应原生页；不预取相邻分页或未选筛选结果。 _Avoid_: 批量抓取、预测性预加载、陈旧缓存结果

**短评导航最新意图**: 无刷新导航中的在途请求可被浏览器前进或后退打断；被打断请求的结果不得更新阅读流、选择状态或 URL，最新历史目标始终优先。 _Avoid_: 旧响应覆盖新选择、不可打断的加载、历史导航整页刷新

**短评状态索引**: 作品短评总览页页头中按豆瓣原生页面提供的观看状态呈现的可点击统计；它是“观看状态”浏览轴的当前位置与各可用状态短评规模的共同表达。 _Avoid_: 不含数量的装饰性标签、与观看状态无关的作品统计、虚构原生缺失的状态

**无海报短评页头**: 仅以短评类别、作品名、状态索引与原生出口建立身份的作品短评总览页页头；它不复刻作品详情页的海报 Hero。 _Avoid_: 缩小版作品 Hero、页头海报、详情页镜像

**无侧栏短评阅读页**: 作品短评总览页以短评阅读流为唯一主体，不保留原生的海报、演职员或预告片摘要侧栏；作品详情由页头出口承接。 _Avoid_: 详情摘要侧栏、双重作品信息、与正文争夺注意力的辅助栏

**移动端短评浏览控制台**: 作品短评总览页在窄屏上的两组浏览控件，排序在上，评分在下；组内沿用原生选项文案并在空间不足时换行，与移动端影评浏览控制台采用同一形态，使全部选项无需横向滚动即可直接可见。 _Avoid_: 筛选抽屉、遮挡阅读的弹窗、横向滚动隐藏选项

**短评空结果**: 当前观看状态、排序或评分筛选没有匹配短评时的有效总览结果；它保留作品身份与浏览轴，并提供回到全部短评的出口。 _Avoid_: 空白阅读流、把空结果报告为加载错误

**读者头像**: 短评、影评与回应作者的正圆头像；无图或加载失败时回退为中性深色表面上的首字母。 _Avoid_: 强调绿实心占位、裂图、与演职员肖像混用形状

**演职员肖像**: 演职员总览页中以圆角方框呈现的创作者肖像，用于与读者头像区分身份。 _Avoid_: 读者头像、正圆评论头像

**短评页动效契约**: 作品短评总览页只以简短的页面淡入、按压反馈、悬停反馈和滚动时的导航材质变化表达状态；筛选、分页、键盘操作和短评阅读流不使用表演性动效。 _Avoid_: 逐条短评入场、筛选过场、分页加载秀、仅靠动效传达状态

**短评完整阅读**: 作品短评总览页中直接呈现一条短评的全部可用正文，而非详情页短评分区中的截断预览或弹窗内容。 _Avoid_: 短评摘要、强制截断、以弹窗替代阅读流

**原生短评分页导航**: 作品短评总览页末尾通向相邻短评页面的豆瓣原生链接集合；增强页重新编排其阅读节奏，但不以无限滚动取代 URL 化分页。 _Avoid_: 无限滚动、脚本内分页状态、不可链接的加载更多

### 影评 / 剧评总览页

**作品影评 / 剧评总览页**: 豆瓣 `movie.douban.com/subject/<id>/reviews` 上按排序与评分筛选浏览当前作品影评或剧评的独立页面；它完整替代原生影评 / 剧评页，不是作品详情页影评分区的延伸。 _Avoid_: 详情页影评分区、单篇影评页、短评列表

**原生影评互动出口**: 作品影评 / 剧评总览页中由豆瓣原页面承担的“有用”“没用”投票、撰写评论、展开摘要与回应入口；增强页适配这些出口及其既有状态，但不重新实现账户写入协议。 _Avoid_: 增强影评编辑器、脚本投票 API、独立的影评展开协议

**影评投票方向**: 同一篇影评当前选择的“有用”或“没用”之一；用户可从任一方向改投另一方向，但不能取消为未投票。 _Avoid_: 短评的一次性有用规则、双向同时选中、取消投票

**影评投票登录续接**: 未登录用户发起影评投票时保留的单次互动意图；认证成功并获得新页面状态后，系统只恢复该篇影评的原目标方向一次。 _Avoid_: 要求用户再次点击、恢复写影评流程、重复投票、模糊的认证后重定向

**影评浏览轴**: 作品影评 / 剧评总览页中彼此独立的单选浏览维度：排序与评分筛选。排序保留最受欢迎、最新发布和我关注的原生选项；两条轴不可合并为同一个筛选器。 _Avoid_: 单一综合筛选器、隐藏我关注的、脚本私有排序

**移动端影评浏览控制台**: 作品影评 / 剧评总览页在窄屏上的两组浏览控件，排序在上，评分在下。组内沿用原生选项文案，可在空间不足时换行，使可用选项直接可见。 _Avoid_: 两组共用横向滚动条、筛选抽屉

**影评关注排序登录续接**: 未登录用户选择“我关注的”排序时保留的单次浏览意图；认证成功后在当前影评 / 剧评总览页内无刷新获取并呈现该原生排序结果。 _Avoid_: 跳至豆瓣首页、要求再次选择、接管原生写作流程、脚本私有关注列表

**影评页无刷新导航**: 在当前影评 / 剧评总览页内请求目标原生影评页、提取并替换阅读数据，同时同步规范 URL 与浏览器历史的导航方式；排序、评分筛选和分页均属于这一方式，不能触发整页刷新。新数据成功后才写入历史；浏览器前进与后退同样无刷新地恢复对应结果，完成后滚动到影评阅读流顶部。 _Avoid_: 整页跳转、脚本私有筛选状态、无限滚动、遮挡全页的加载层

**影评阅读目录**: 作品影评 / 剧评总览页以长文标题和摘要为主体、以作者身份信息和互动出口作页边层级的阅读流；它与短评总览页共享同一设计语言，但不把长评伪装成放大的短评卡片。 _Avoid_: 海报 Hero、圆角大卡片网格、短评式正文密度、装饰性统计

**影评页挂载保护**: 仅当作品身份、返回出口、原生浏览轴、写评论出口以及有效影评集或已验证空结果均可提取时，才以增强页替代原生页面；关键结构缺失时保留原生页面。 _Avoid_: 登录页或异常页的增强空壳、把空结果当成提取失败、先隐藏后提取

**影评空目录**: 当前原生排序或评分筛选没有匹配影评时的有效总览结果；它保留作品身份和当前浏览轴，并提供回到全部剧评的原生筛选出口。 _Avoid_: 空白阅读流、回退原生页、把空结果报告为加载错误、虚构推荐内容

**影评静默切换**: 影评页无刷新导航的局部加载反馈：被触发的导航控件即时按压、高亮目标并暂时锁定浏览轴；影评流固定位置显示短暂细状态轨，旧结果保留至新结果成功替换。失败时恢复原选择并在流内说明重试动作。它不使用 spinner、骨架屏、逐条入场或全页遮罩；辅助技术通过 `aria-live` 获得当前加载语义。 _Avoid_: 表演性加载过场、延迟输入反馈、静默失败、等待弹窗

**影评正文**: 一篇影评的完整可阅读内容，与列表卡片中的摘要不同；内容不可获得时必须明确失败，不以摘要替代。 _Avoid_: 影评摘要、截断正文

**影评完整阅读入口**: 作品影评 / 剧评总览页中由影评卡片主体触发的当前上下文完整阅读；作者主页、投票、回应与豆瓣原文均保留为独立出口。 _Avoid_: 点击作者即打开正文、整张卡片劫持所有链接、与原生摘要展开并存的第二阅读协议

**影评回应**: 影评完整阅读中针对一篇影评的回应列表与发布入口；`domains/review-reader` 拥有影评回应的数据层（`review-comments.tsx`、`review-comments-api.ts`、`use-review-comments.ts`），界面复用 `shared/components/media-responses` 的 **共享评论面板**，不另写一套评论 UI，也不等同于新开一页的豆瓣原文。 _Avoid_: 把回应当成独立影评分区、页面各自抓取回应、为影评复制评论组件

**影评剧透校样提示**: 由原生剧透标记派生、在影评目录卡片与完整阅读中一致呈现的内容风险提示；它在正文前以文字与非颜色视觉线索说明可能剧透，但不隐藏或模糊内容。 _Avoid_: 评分金色、仅靠颜色、动画警告、剧透遮罩、第二道显示确认

### 小组讨论

**小组讨论 / 讨论区**: 与当前作品关联的话题入口集合（来自"小组讨论"或"讨论区"两种 DOM 结构）。增强页展示话题摘要，点击摘要在 **讨论弹窗** 中打开原生讨论页并就地阅读与回应；修饰键与中键点击保留原生新标签页行为。三种 DOM 变体（小组讨论 table + 讨论区 Type 1 `.mod .mv-discussion-list` + 讨论区 Type 2 `.section-discussion`）互斥出现，提取器自动检测。话题链接可能跨多个豆瓣子域名（小组话题使用 `www.douban.com/group/topic/`、条目讨论使用 `movie.douban.com/subject/…/discussion/`）；讨论提取器的 URL 安全验证允许任意 `*.douban.com` 子域名。 _Avoid_: 短评、影评、只在卡片内展开正文、把讨论回应写进媒体回应数据

**讨论弹窗**: 由 **小组讨论 / 讨论区** 卡片打开的阅读弹窗，基于 `shared/components/modal/reader-modal` 在增强页内读取原生讨论页；提供正文、点赞、收藏到豆列（含搜索、新建与封面取景）、发布回应、回应点赞与回应图片，登录缺失时交给登录弹窗续接。讨论状态以豆瓣原生页面与 `ck` 会话为准，ATV 不保存讨论副本。 _Avoid_: 只把豆瓣原生讨论页当唯一阅读路径、另建讨论后端、与原生讨论页事件双向同步

**讨论抽屉**: 作品讨论区的「查看全部」在原页打开抽屉。`domains/subject-discussions` 辨认小组和作品论坛、读取原生话题列表和后页。小组提供原生分类、置顶收纳与小组资料，论坛提供按回应数和按回应时间两种原生排序。搜索只匹配已加载标题、作者和集数；点开话题时保留列表、搜索与滚动位置。加入、退出与关注在抽屉内操作，操作结果以豆瓣返回的成员状态为准。关注入口只对未加入者显示，推荐入口在加入前后都可用。发帖沿用豆瓣原生入口。\n\n**讨论回应数**: 话题已有回应的数量；原生回应单元格留空表示零回应，而 `.mv-hot-discussion-list` 内的隐藏热门讨论行不会被计入，单元格缺失或内容无法解析表示数量未知。

### 架构概念

**共享评论面板**: `shared/components/media-responses` 中供照片、预告片、影评与讨论共用的回应界面；`CommentComposer` 负责草稿、回应目标、广播选项与图片附件，`CommentItem` 负责署名、引用与回应按钮，`CommentEntry` 负责计数气泡，`CommentAttachments` 负责图片选择与预览。各宿主只提供数据与提交原语，不重写评论 UI；计数同时出现在回应入口气泡和展开后的面板标题。 _Avoid_: 每个弹窗各写一套评论样式、把宿主专属字段塞进共享组件、让共享组件持有页面状态

**死 CSS**: 在已声明的源码与宿主 DOM 证据中没有可匹配目标节点的项目拥有 CSS 规则；它不是“当前某一次页面访问没有显示”的同义词。 _Avoid_: 未验证 CSS、失效声明、暂时隐藏的样式

**死 CSS 候选**: 缺少静态使用证据且不受未解析动态 CSS 或宿主页面依赖影响的 CSS 规则；它需要先报告再删除。 _Avoid_: 自动删除样式、确定无用变量

**死 CSS 规则**: 一条完整 CSS rule 的所有 selector 分支都没有静态使用证据的死 CSS 候选。 _Avoid_: 死声明、未覆盖规则

**死 selector 分支**: 一条仍有使用证据的 CSS rule 中，单独没有使用证据的 selector 分支；移除它不能改变其他分支的样式语义。 _Avoid_: 死 CSS 规则、无效 selector

**CSS 运行时表达式**: class、DOM selector 或 attribute 等无法直接由静态分析枚举的源码表达式；审计器单独记录这些位置，只有当 CSS selector 无法由其他源码或 DOM 证据确认时才形成 `unverified`。 _Avoid_: 把任意动态表达式直接扩散成整片 CSS 未验证

**未验证 CSS**: CSS selector 分支既没有项目源码证据，也没有目标宿主 DOM 证据；`pnpm check:css` 会失败，必须补充受支持状态的 DOM 夹具或删除不再使用的 selector。它不是死 CSS。 _Avoid_: 未覆盖即无用、低覆盖率 CSS

**宿主选择器**: 项目样式用于匹配豆瓣原生文档节点的 selector；它的使用证据来自 `tests/fixtures/` 中注明来源与状态的宿主 DOM 夹具，而不要求在项目 TSX 中再次出现同名 class。登录主题目前覆盖短信、密码与二维码三个状态。 _Avoid_: 第三方样式、外部 CSS

**Host integration boundary**: The narrow layer where douban-plus reads or interoperates with Douban’s existing document and browser platform APIs. The verified login frame and sandboxed account challenge are explicit iframe integrations. The photo upload modal reads the native form and submits to verified same-origin endpoints ([ADR-0014](./docs/adr/0014-native-photo-upload-in-same-origin-frame.md)). _Avoid_: imperative UI, DOM-builder

**页面模块所有权**: `movie-home`、`subject`、`subject-all-photos`、`subject-celebrities`、`subject-comments`、`subject-reviews`、`personage` 与 `people` 各自拥有页面组件、领域数据类型、DOM 提取、页面语义的外部数据读写适配、运行时补全和页面专属样式。跨 subject 路由的作品标记与登录分别由 `shared/components/interest-form/` 和 `shared/components/login-modal/` 拥有；跨路由的影评阅读与照片阅读分别由独立 `domains/review-reader` 和 `domains/photo-reader` 深模块拥有；照片与预告片共用的回应面板由 `shared/components/media-responses/` 拥有。它们都经公开入口服务多个页面，且不得反向导入任何页面模块。其余共享层只承载不含页面语义的设计 token、基础布局、通用导航、模态、小型交互原语及通用 HTTP、缓存、DOM 工具和样式。顶层入口只根据 URL 选择并挂载页面运行时；它只能使用模块公开入口，并通过唯一的样式清单加载模块与共享样式。页面模块彼此不依赖，模块内部实现不得被模块外部生产代码深层导入，共享层也不得反向依赖页面模块；白盒单元测试可作为模块实现的一部分直接测试内部 seam。跨越模块边界的领域类型只能经公开契约传递；为迁移创建的兼容转发必须随所属模块迁移完成而删除。 _Avoid_: 让人物页复用 subject 的数据契约、把非复用的页面语义请求适配留在共享层、让共享组件导入页面分区文案、在入口层堆积页面数据判断、跨模块或跨层深层导入、永久共享页面领域模型、把页面样式伪装成共享样式

**影评阅读模块**: 为多个作品路由提供同一篇影评的目录卡片、完整阅读、完整阅读内的回应与可换边投票的独立深模块 (`domains/review-reader`)；回应由 `review-comments.tsx` 与 `use-review-comments.ts` 内部控制，不单独对外导出。它只通过公开契约接收影评呈现数据、账户守卫与原生互动适配，不拥有任一页面的路由、DOM 提取或目录构图。 _Avoid_: 把影评阅读塞进 shared、从一个 page module 深层导入到另一个、每个影评页面复制一套投票状态

**照片阅读模块**: 为作品图集总览页与人物页图集提供同一套照片查看、原图资料、推荐收藏与回应面板的独立深模块 (`domains/photo-reader`)；页面模块只提供已提取的照片数据与登录续接，不拥有查看器、回应协议或社交动作。 _Avoid_: 把查看器留在某个 page module、页面各自维护回应状态、在 shared 中导入页面数据结构

## Architecture

GreaseMonkey-style userscript built with TypeScript, Vite, vite-plugin-monkey, and Preact. The active subject UI uses traditional TSX modules: components are functions returning JSX, filenames are kebab-case, and runtime orchestration renders Preact at narrow mount seams.

`src/build/` was the legacy DOM-builder layer from the pre-Preact architecture and has been retired. Do not recreate it. Page-specific work belongs to its page module; cross-page experiences belong to `src/domains/` (`review-reader`, `photo-reader`); only page-agnostic Preact primitives, plus the cross-subject `interest-form`, `login-modal`, and `media-responses` components, belong under `src/shared/components/`.

External rating data flows through **extract → resolve → Preact render** within the `subject` page module. Its `resolve/` layer is the testable middle: it takes a `ResolutionContext`, runs HTTP fetches in parallel, and returns typed results without touching the DOM. `src/modules/subject/runtime/use-external-ratings.ts` owns the runtime lifecycle; there is no DOM `apply.ts` bridge.

### Module layout

```
src/
  main.ts              — route entry; imports page-module public APIs, the page-mount primitive, the login-frame theme, and the stylesheet manifest
  modules/
    movie-home/        — movie-site homepage module
      domain.ts        — homepage-owned extraction data contracts
      extract/         — native homepage validation and extraction
      index.ts         — public route mount
      presentation/    — homepage composition, search form, and hot-movie paging
      runtime/         — atomic mount and history-entry state
      styles/          — homepage page styles
    subject/           — subject page module
      index.ts          — public route mount
      domain.ts         — subject-owned domain types and values
      api/              — subject-specific external reads and writes
        external-ratings/
          imdb/              — IMDb rating interface and parsers
          metacritic/        — Metacritic page and Wikidata resolution
            wikidata/
          rotten-tomatoes/   — RT page, scorecard, snapshot and target resolution
            wikidata/
          shared/             — rating page identity, Wikidata client and target cache
      extract/          — subject DOM extraction
      navigation/       — section copy, derived section nav items, and sticky-nav presentation
      resolve/          — subject rating resolution seam
      runtime/          — subject host integration and lifecycle
      styles/           — subject page styles
      comments/ details/ discussions/ reviews/ hero/ media/ ratings/ search/
                        — subject UI experiences
    subject-all-photos/  — all_photos gallery overview page module
    subject-celebrities/ — cast/crew page module
    subject-comments/    — short-comment overview page module
    subject-reviews/     — review / critique overview page module
    personage/           — personage page module
      domain.ts           — personage-owned domain types
      extract/            — personage DOM extraction
      index.ts            — public route mount
      presentation/       — personage page composition and sections
      runtime/            — personage host integration and lifecycle
      styles/             — personage page styles
    people/              — user profile (/people/<id>/) page module
      domain.ts           — people-owned domain types and URL helpers
      extract/            — people DOM extraction
      index.ts            — public route mount
      presentation/       — people page composition and hero
      runtime/            — people route guard and mount lifecycle
      section-identity.ts — people section/nav/ledger derivation
      styles/             — people page styles
  domains/
    review-reader/       — cross-page deep domain module for review reading, including review responses with their own data layer over the shared comment panel
      domain.ts         — Review type and cross-page contracts
      index.ts          — public API (ReviewCard, ReviewContentModal, ReviewModal, ReviewVoteButtons, resumeReviewVote, postReviewVote, reviewVoteApi)
      review-card.tsx
      review-modal.tsx
      review-content-modal.tsx
      review-comments.tsx
      review-comments-api.ts
      use-review-comments.ts
      review-vote.ts
      review-vote-state.ts
      review-vote-buttons.tsx
      review-identity.ts
      resume-review-vote.ts
      use-review-content.ts
      spoiler-note.tsx
      reader.css
    photo-reader/        — cross-page deep domain module for photo viewing, photo responses and photo social actions
      index.ts          — public API (photoPageUrl, PhotoCommentsModal, PhotoViewerSource)
      types.ts          — photo domain contracts
      photo-detail.ts   — photo identity/URL parsing
      extract-photo-detail.ts — detail-page extraction seam
      photo-viewer.tsx  — full-screen viewer: preview→full image, close, response panel slot
      photo-comments-modal.tsx — photo responses panel over media-responses
      photo-actions.ts  — recommend / favorite writes and login-required error
      photo-social-actions.tsx — social action row
      personage-photo-responses.ts — personage photo response composition
      viewer.css
  shared/
    components/        — reusable leaf UI, layout, canonical modal primitives (including the reader modal and article skeleton), the shared comment panel over media responses, and the cross-subject interest-form/login-modal experiences
    hooks/             — reusable Preact hooks
    runtime/           — page-agnostic enhanced-root, PageMount, and native-navigation primitives
    styles/            — tokens, base, layout, modal, and shared poster styles
    utils/             — generic cache, DOM, request, spring, and image helpers
    voting/            — reusable vote state machine and lifecycle (cross-page)
  styles.css           — single stylesheet manifest imported by main.ts
```

### Rating resolution strategy

`resolveAll` in `orchestrate.ts` starts each external rating source independently and publishes that source's result as soon as it settles:

1. IMDb title and season pages are the primary rating source. Network errors, timeouts, 408, 425 and 5xx responses from title pages, season pages or episode-to-parent verification pages receive one retry; cancellation and explicit client errors such as 404 do not. The site's GraphQL request is a fallback if the page cannot be fetched or parsed. The unique title ID is extracted only from trusted IMDb title links or a unique visible `tt` value; multiple different IDs are ambiguous. The userscript verifies media type and title ID; for seasons it also verifies the parent series, selected season, complete episode list, and unique episode IDs before computing a vote-weighted average. IMDb may include an unrated `S1.E0` unaired pilot in a season list; accept it only when explicitly labeled and zero-vote, and exclude it from the average. GraphQL season fallback follows every cursor page and checks the final item count against `total`; it must not compute from only the first 50 episodes. If Douban's IMDb link points to an episode, its parent series must be read and verified from the IMDb episode page first. Only after IMDb page and GraphQL paths cannot provide a verifiable result may a Wikidata snapshot be considered; it requires an exact P345 and/or P4529 match, matching media type, P444 issued by IMDb (P447), a user-rating count (P7887), an IMDb reference, and a point-in-time/retrieval date. A verified IMDb page with no score does not trigger a stale Wikidata override. Season claims must match through P4908/P527 and P1545; a series-level Wikidata score is accepted only with an exact P518 season qualifier. No parent-series or unrelated-episode rating is substituted.
2. Metacritic resolves IMDb IDs and Douban subject IDs through Wikidata's Metacritic identifier (P1712). It checks movie, series, season, canonical page, season number and parent series before parsing both scores from the same response: Metascore (0–100) from the matching JSON-LD object and User score (0–10) from the visible page. The User Ratings link must identify the verified object, including its exact season; its count is rating votes, not written comments. Explicit TBD is a valid missing audience side. If either side is malformed or its identity is uncertain, the other valid side can display, but the partial result does not replace or renew a snapshot. Episode IMDb IDs resolve through their linked season; series mappings resolve a season through Wikidata's ordered season claims.
3. RT uses the same IMDb and Douban identity inputs to find an active RT identifier (P1258), then verifies film, series, or season identity. Episode IMDb IDs resolve through the parent series and its season page. The RT adapter verifies the canonical page and media type before reading the current `mediaScorecard` fields. Critics and audience scores can be absent independently, and audience scores retain the page's default audience group.
4. Each result carries an independent pending/resolved state. Unmounting aborts requests and prevents late results from updating the page.

`resolveAll` accepts the already-extracted `ResolutionContext` and none of the resolution implementation reads the DOM. `SubjectPageRuntime` owns the asynchronous lifecycle; `ExternalRating({ source, rating, resolved })` owns the shared logo and loading/empty/loaded display state. RT ratings are cached locally with the verified subject, RT target, audience group and retrieval time.

Metacritic snapshots use the v2 namespace and store both sides as one object from the same response. A complete dual-score response or an explicitly TBD single side replaces the prior snapshot atomically; partial parse failures never write or renew it. RT and Metacritic snapshots are fresh below 7 days, shown as stale while refresh is attempted from day 7 through day 30, and hidden after 30 days or for future-dated timestamps. Verified target mappings are cached separately for 30 days and rechecked after 24 hours.

### External rating integration tests

`tests/runtime/subject-runtime-*.test.tsx` exercise the real `SubjectPageRuntime` while replacing only the GM network boundary and controlling time. Cases are split by rating behavior; `subject-runtime-test-utils.ts` owns shared request mocking and subject fixtures. They cover identity mapping, score display, per-source completion, snapshots, season conflicts, episode links and request timeouts.

### QA / E2E harness

`pnpm run test:e2e` runs `tests/qa.ts` against real Douban subject pages with Playwright Edge (`channel: "msedge"`). It injects the built userscript from `dist/douban-plus.user.js`, so the harness guards that `dist/` is fresh relative to `src/` and `vite.config.ts`; run `pnpm run build` first after source changes.

The QA assertions are split by responsibility under `tests/qa/`:

| File | Responsibility |
| --- | --- |
| `assert-core.ts` | root/hero/rating/title/sticky-nav/script-error checks |
| `assert-sections.ts` | cast/photos/recommendations/comments/streaming/awards/info-grid |
| `assert-interactions.ts` | inline expansion, comment overlay, voting, interest modal |
| `assert-media.ts` | TV streaming popup, poster modal, trailer/video modal |
| `assert-screenshots.ts` | screenshot lifecycle and screenshot-specific invariants |
| `assert-scroll.ts` | scroll-flash regression: rapid scroll-up stacking order + will-change audit |
| `assert-perf.ts` | per-page jank measurement: FPS monitor injection, slow/fast/micro/ nav-threshold / carousel / mobile scenarios |
| `assert-helpers.ts` | shared helpers for warnings, failures, overlay cleanup |
| `runner.ts` | external QA runner seam: launch browser, run scenarios, close browser, return exit code |
| `scenario-runner.ts` | per-scenario orchestration: fresh context per attempt, userscript injection, assertion phases, retry/deadline |

Warnings are categorized as `data-missing`, `auth-dependent`, or `browser-policy`. They do not fail CI by default. Interaction-blocked or product-uncertain behavior should be recorded as a failure, not downgraded to a warning.

Screenshots are part of the e2e contract. Each scenario owns exactly three screenshots in `tests/screenshots/`: `hero`, `full`, and `mobile`. Before capture, the harness closes ATV overlays, removes external Douban login/backdrop overlays, restores the desktop viewport, and resets `scrollY` to `0`; the mobile capture also resets to the top after resizing. Stale screenshots for scenarios no longer in `SCENARIOS` are cleaned up before the run.

`tests/qa.ts` is a thin CLI entry over `runQa()` (deepened 2026-07-08). The QA runner creates a fresh Playwright `BrowserContext` for every scenario attempt, so retries do not inherit cookies, storage, visited-link state, or mutated page state from a failed attempt. `runQa()` returns an exit code instead of exiting internally; only the CLI facade calls `process.exit()`.

### Standalone performance test runner

`tests/perf-runner.ts` is a standalone performance and visual regression test that runs outside the QA harness:

```
npx tsx tests/perf-runner.ts
```

It tests **4 pages × 20 scenarios = 80 runs**, measuring FPS and jank via an injected `requestAnimationFrame` monitor:

| Category | Scenarios |
| --- | --- |
| Baseline (8) | slow-scroll, fast-scroll, nav-threshold-x12, section-jump, carousel-scroll, vert+horiz-simult, micro-scroll-x20, mobile-scroll |
| Direction & timing (5) | dir-reversal-x8, keyboard-pgdn-pgup, bottom-bounce-x6, inertia-decay, touch-flick-stop |
| Page-state interference (4) | cold-scroll-immediate, tab-switch-resume, scroll+hover, fatigue-8s |
| Extreme input (3) | wheel-spike, scroll-event-flood, resize+scroll |

Thresholds: avgFps ≥ 55 & jank ≤ 1% (PASS), jank ≤ 2.5% (WARN). The runner creates a headless Playwright Edge context, injects the built userscript (from `dist/douban-plus.user.js`), and measures per-scenario jank with a zero-dependency FPS monitor. Start with `pnpm run build` to ensure a fresh userscript build.

The 20 scenarios are designed to isolate different performance dimensions: slow scrolling measures compositor jank, fast scrolling reveals layout storm, nav-threshold targets sticky-nav visibility transitions, micro-scroll targets scroll handler overhead, and extreme-input scenarios test resilience against rapid event delivery.

### Current deep modules

1. **Subject page Preact module (2026-07-08)** — `src/modules/subject/` owns the active UI:
   - External seam is `SubjectPage({ data, runtime })`; runtime passes extracted `DoubanData`, resolved host data, and user actions without leaking the Douban document.
   - Internal modules follow user-facing experiences: `hero`, `ratings`, `media`, `details`, `comments`, `reviews`, `discussions`, and `search`.
   - Shared leaf primitives live in `src/shared/components/common`, `src/shared/components/layout`, and `src/shared/components/modal`.
   - Tests live under `tests/modules/subject/` and exercise module interfaces, not retired builder internals.
   - External rating display uses one deep module, `ratings/external-rating.tsx`: callers pass `source`, `rating`, and `resolved`; source-specific score renderers stay internal so skeleton/empty/loaded behavior has one owner.
   - Review-content acquisition lives in `domains/review-reader/`: `use-review-content.ts` treats native page HTML and fetched review-page HTML as internal adapters, and `review-content-modal.tsx` passes the result to the visual `ReviewModal`, which receives only loading, loaded sanitized 影评正文, or error state.
   - `SubjectPage` owns cross-surface UI state that must stay synchronized between cards and modals. The vote-state machine has one owner: `createVoteState` in `shared/voting/vote-state.ts` produces a `VoteApi`; `shared/voting/use-vote-state.ts` and `shared/voting/use-vote-action.ts` both consume that `VoteApi` directly — no hand-assembled strategy shape at the composition root. `comments/comment-vote-state.ts` exports `commentVoteApi`; `domains/review-reader/review-vote-state.ts` exports `reviewVoteApi`.
   - Vote buttons support controlled and standalone modes. Inside `SubjectPage`, card and modal buttons must read/write the same owner state; standalone section tests can still rely on local button state. `shared/voting/use-vote-action.ts` accepts a `VoteTransitionApi` (the `optimistic`/`resolve`/`votedOf` subset of `VoteApi`) plus per-instance wiring, so the hook owns only the async orchestration and touches the half of the state machine it actually uses.

2. **Resolved-comment runtime hook (2026-07-16)** — `modules/subject/runtime/use-resolved-comments.ts` remains a Preact hook and owns profile-link deduplication, GM profile fetches, detached HTML parsing, cache reads/writes, cancellation, avatar fallback, and the resolved-comment projection. `SubjectPageRuntime` supplies resolved comments through the runtime value; the page only renders those values in comment cards and the comment modal. No profile lookup, profile-link key, avatar Map, document, or network lifecycle leaks through the page-composition seam.

3. **Trailer acquisition runtime hook (2026-07-13)** — `modules/subject/runtime/use-trailer-acquisition.ts` owns trailer-page fetches, detached LD+JSON parsing, cancellation, failure fallback, and native-window opening while retaining Preact's lifecycle. The subject media module owns both `TrailerModal` and its subject-specific `VideoModal`; the latter renders controlled acquisition state and routes dismissal through the canonical shared modal close lifecycle without host/network knowledge.

4. **Native-summary adoption runtime hook (2026-07-16)** — `modules/subject/runtime/use-native-summary.ts` owns selecting Douban's native expansion trigger, reading the pre-expansion visible text, clicking, rereading the post-expansion visible text, and falling back to extracted text. `SubjectPageRuntime` provides the adopted summary result through the runtime value; `HeroSummary` only controls its own collapsed/expanded presentation and never receives a host callback or document knowledge.

5. **External rating acquisition (2026-11-15; IMDb fallback 2026-11-24)** — the `subject` page runtime owns per-source lifecycle; provider and identity work stays within `subject/api/external-ratings`. Each provider folder owns its entry module and internal resolver/parser modules; `shared/` contains the Wikidata request client, structured-page reader and verified-target cache used across providers:
   - IMDb ratings use the exact IMDb title page for movies/series or complete IMDb season page for seasons first; GraphQL is a fallback for page access/parse failures. The page path verifies title identity and type; season data also verifies the parent series and computes a vote-weighted average. A single-episode link must resolve through its verified parent series. Wikidata remains a final snapshot fallback and requires explicit IMDb issuer, user-vote count, source reference, and current work/season identity. The score card does not add a Wikidata date label.
   - Metacritic resolves IMDb and Douban identifiers through Wikidata P1712, validates the exact movie/series/season page, and reads its JSON-LD aggregate rating. Verified targets and scores use separate caches.
   - Rotten Tomatoes resolves IMDb and Douban identifiers through Wikidata P1258, validates the exact RT page and season identity, parses `scorePercent`, and stores only verified snapshots. Verified targets use a separate cache.

6. **Canonical modal module (2026-07-09)** — `src/shared/components/modal/modal-shell.tsx` is the single modal implementation:
   - `ModalShell` owns dialog semantics, `aria-modal`, body scroll lock, outside-click close, Escape close, close-transition timing, and focus trap behavior
   - `ModalSession` localizes same-instance reopen detection. `useModalRequest` creates a fresh request object per open; page composition wraps each active semantic modal in its local session, while `ModalShell` consumes the private session through context to reset a closing animation. Semantic modal interfaces carry only domain data and `onClose`, never animation request numbers.
   - Comment, review, interest, login, poster, and video modals all render through `ModalShell`
   - Poster/video no longer use the retired DOM `createOverlay` seam; their imperative openers render Preact content into a temporary host and restore trigger focus on close
7. **Subject page runtime module (2026-07-08)** — `src/main.ts` is a thin startup facade: it imports each page module's public entry plus the login-frame theme, selects a mount by URL via `shared/runtime/page-mount`, and mounts one page; the movie-home module validates the current native homepage before replacing it and stores only its hot-movie group in the current history entry:
   - External runtime seam is `mountSubject(doc?)`: guard duplicate mounts, extract `DoubanData`, render Preact, insert DOM, and start post-render effects
   - Runtime effects are localized: avatars, late-series acquisition, sticky nav reveal, and active-section tracking each live behind a small internal module; review-content acquisition is owned by `domains/review-reader`
   - External rating resolution, first-broadcast lookup, and native summary expansion live in `SubjectPageRuntime` under `src/modules/subject/runtime/`. Shared `StickyNav` owns visibility, search shortcuts, and focus. Page modules supply their titles and navigation sections. `useSeriesRuntime` owns the initial/late series result, current-series identity, more-link adoption, DOM observation, and cleanup
   - Web API lifecycle matches the platform contracts: `useSeriesRuntime` observes late series DOM and disconnects on unmount; `useStickyNavigation` combines `IntersectionObserver` layout notifications with a requestAnimationFrame-coalesced scroll-margin boundary check for active-section updates, using each target's computed `scroll-margin-top` as the shared click-and-scroll anchor

8. **作品标记 module (2026-07-28)** — `src/shared/components/interest-form/` owns the complete "想看 / 在看 / 看过" flow:
   - External seam is `useInterestMarking({ subjectId, subjectTitle, loggedIn, onLoginRequired, adapters })`; it returns the Hero callbacks and optional Interest form, so Subject page does not learn form lifecycle or writes.
   - The module localizes the account gate, login request, modal state, save/remove callbacks, API result handling, and successful page-state projection after every successful write; page composition supplies the rendered interest state without owning form lifecycle or writes.
   - All hero actions open the enhanced form after login; original Douban interest-button proxying is not part of the flow
   - Tests inject write adapters at the module seam, exercising login, failure, save, and removal without reaching through the implementation

9. **QA scenario runner module (2026-07-08)** — `tests/qa.ts` is a CLI facade over `tests/qa/runner.ts` and `tests/qa/scenario-runner.ts`:
   - External seam is `runQa(options?)`, which owns browser startup, reporter lifecycle, screenshot cleanup, scenario fan-out, browser shutdown, summary printing, and exit-code calculation
   - `runScenario(browser, scenario)` owns page navigation, userscript injection, ATV error collection, phased assertions, retry, deadline, and cleanup
   - Each attempt gets a fresh Playwright context and closes both page and context in `finally`, matching Playwright's isolation model and avoiding state carry-over from failed attempts
   - Screenshot capture remains part of the scenario assertion phases, not an optional post-process

10. **Account-gated actions (2026-07-28)** — 作品标记 owns its account gate in `src/shared/components/interest-form/use-interest-marking.tsx`; short-comment and review voting keep their page-level guards, while all three reuse `src/shared/components/login-modal/` for login presentation:

- Account-gated actions are: interest marking, short-comment voting, and review useful/useless voting
  - Logged-out attempts open an ATV modal shell, and `mountNativeLoginFrame` creates the official `accounts.douban.com/passport/login_popup` iframe directly. The login module owns iframe creation, trusted-origin/path validation, styling, load/error state, `ck` session detection, and cleanup; it never discovers or mutates host-page login triggers, native dialog wrappers, or masks.
  - This keeps the authentication provider at the account-origin boundary. Subject pages, review pages, and other callers only request a login session and receive the authenticated continuation; they do not depend on which Douban page DOM happens to be mounted.
  - The userscript also matches `accounts.douban.com/passport/login*` and runs only `src/shared/components/login-modal/login-frame-theme.ts` there, so the iframe receives ATV login styling without copying login DOM, reading credentials, binding submit handlers, or running the subject app in the account origin
  - Comment and review vote controls receive preflight guards so counts do not briefly change and roll back when the user is logged out
  - API modules still keep their `ck` checks as the final safety net

11. **照片阅读领域模块 (2026-11-30)** — `src/domains/photo-reader/` is the single owner of photo viewing for the subject all-photos gallery and the personage gallery, and of the photo responses panel that the subject page also reuses:

    - Public entry is `index.ts`: `PhotoViewerSource` (the minimum photo contract), `photoPageUrl(id)` for the native detail link, and `PhotoCommentsModal` for the responses panel. Page modules pass extracted photos plus `onLoginRequired`; they never build a viewer, fetch responses, or write recommend/favorite requests.
    - `photo-viewer.tsx` owns the preview→full-image handoff, keyboard and overlay close, and the response panel slot; `photo-detail.ts` and `extract-photo-detail.ts` own photo identity, detail-page extraction and comment pages; `photo-actions.ts` owns recommend/favorite writes and converts the login-required response into `PhotoActionLoginRequiredError` so pages can resume through the shared login modal.
    - Pages only own triggers and extracted data: the all-photos and personage pages open the shared viewer, and the subject page opens the same responses modal for its photo strip, so photo behaviour cannot drift between routes.

12. **Shared media responses and comment panel (2026-11-30; shared panel 2026-12-01)** — `src/shared/components/media-responses/` owns the response list and comment UI used by photos, subject trailers, reviews and discussions:

    - `response-panel.tsx` exports `MediaResponsesList` and `MediaResponseComposer`; `comment-composer.tsx`, `comment-item.tsx`, `comment-panel-controls.tsx` and `comment-attachments.tsx` own the shared composer, byline/quote/reply, count bubble and image attachment UI; `legacy-responses.ts` owns `extractLegacyResponses`, `postLegacyResponse`, and `MediaResponseLoginRequiredError`.
    - Callers supply a same-origin response-page URL plus the current `ck`; the module parses, posts, and raises a login-required error instead of holding page state. The trailer modal reads the trailer page's responses through `subject/media/trailer-responses.tsx`; review responses keep their data layer in `domains/review-reader` but render through the same panel, and the discussion modal reuses the list, composer and count entry over the native topic page.

13. **Shared reader modal (2026-12-01)** — `src/shared/components/modal/reader-modal.tsx` owns the slide-in reading surface shared by review reading and the discussion modal:

    - `ReaderModal` owns the article column, toolbar, comments toggle, count bubble and close control; `ModalCommentPanel` wraps the right-hand comment panel over `ModalShell`, and `reader-article-skeleton.tsx` provides the article loading placeholder.
    - Each reader supplies only article content, comment panel content and the comment count; it does not reimplement the open/close animation, focus lifecycle or panel geometry.

### Resolved-comment host integration

`modules/subject/runtime/use-resolved-comments.ts` is the explicit host integration owner for resolved comments while retaining Preact's hook lifecycle. It uses the host document only for the profile-request referer, parses profile HTML into detached documents, and returns comments with resolved-avatar fallback applied to `SubjectPageRuntime`. The page-composition seam receives resolved comments and never starts requests, reads browser globals, or selects profile-link keys. Runtime tests cover profile lookup and fallback through the rendered page; Subject tests pass resolved comments directly.

### InfoBlock extraction

`modules/subject/extract/info.ts` is the only owner of `#info` markup traversal. Its internal adapters handle semantic `v:*` fields, label-adjacent text, label-adjacent links, and the selected season; `extractInfo(doc)` is the sole extractor interface, and `modules/subject/runtime/extract-data.ts` receives only the resulting `InfoBlock`. Do not recreate a shared label-traversal seam until a second production extractor actually needs it.

### Key design decisions

- **Preact TSX modules**: UI components are functions returning TSX. Filenames are kebab-case; component identifiers stay PascalCase.
- **Deep subject seam**: Runtime calls `SubjectPageRuntime({ data, doc })`, which calls `SubjectPage({ data, runtime })`; Subject page internals own layout, local UI state, modals, voting affordances, and rating panels without touching the Douban document or network.
- **Style ownership boundary**: CSS follows page ownership under `src/modules/<page>/styles/`, while page-agnostic token, base, layout, modal, and shared poster-rating styles live in `src/shared/styles/`; the cross-subject `interest-form` and `login-modal` own their complete component styles there, while subject Hero's interest panel remains subject-owned. `src/styles.css` is the only manifest. Do not import CSS from TSX modules, do not use CSS Modules for ATV selectors, and do not wrap ATV styles in cascade layers because unlayered Douban author CSS would outrank layered userscript styles. Experience files keep page-specific selectors and states.
- **Scrapers are async**: Each external source gets its own resolver/scraper module. Remote work happens at explicit seams, not inside extractors.
- **No config/layout coupling**: Every rating panel has its own state and display rules. No shared visibility model.
- **Small files by convention, not a LOC gate**: Prefer one experience or seam per file and split when a file starts mixing concerns. There is no hard line-count ceiling; several legitimate modules are 300–750 LOC (e.g. `domains/photo-upload/photo-upload-modal.tsx` 1059, `subject/api/external-ratings/imdb/wikidata-fallback.ts` 753, `domains/photo-reader/photo-comments-modal.tsx` 473). Judge by cohesion, not arithmetic — do not split a single deep module just to make the count smaller.
- **Bottom exports**: All exports are declared at the bottom of each file via a single `export { ... }` block. Never use `export const` or `export function` inline. This makes the module's public API immediately visible at a glance.
- **`@/` import alias**: `@/` maps to `src/`. Use `@/shared/components/foo` or the current module's absolute path instead of deep relative imports that go up 2+ levels. Short relative imports (`./foo`, `../bar`) can stay relative. Configured in `tsconfig.json` (paths), `vite.config.ts` (resolve.alias), and `vitest.config.ts` (resolve.alias).
- **Platform brand dual-icon pattern**: `PlatformBrand` supports an optional `heroIcon` for the first-broadcast display, separate from the default `Icon` used by the streaming provider. Hero area reads `brand.heroIcon ?? brand.Icon`; streaming provider always uses `brand.Icon`. Set both when a platform needs a symbol/wordmark for the hero and a combined (text+logo) icon for the watch-provider list. Currently used by: tencent-video, iqiyi, youku, bilibili.
