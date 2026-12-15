import { readFileSync } from "node:fs";
import path from "node:path";

import type { BrowserContext, Route } from "playwright";

import { ROOT } from "./constants";
import type { Scenario } from "./types";

// 2x3 valid dark PNG buffer so every <img> decodes cleanly with naturalWidth > 0.
const STUB_PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAIAAAADCAIAAAA2iEnWAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64"
);

const MOVIE_HOME_HTML = readFileSync(
  path.join(ROOT, "tests/fixtures/movie-home.html"),
  "utf-8"
);
const PERSONAGE_HTML = readFileSync(
  path.join(ROOT, "tests/fixtures/personage-full.html"),
  "utf-8"
);

const LONG_SUMMARY = [
  "20世纪40年代末，小有成就的青年银行家安迪因涉嫌杀害妻子及她的情人而锒铛入狱。",
  "在这座名为肖申克的监狱内，希望似乎虚无缥缈，终身监禁的惩罚无疑注定了安迪接下来灰暗绝望的人生。",
  "未过多久，安迪尝试接近囚犯中颇有声望的瑞德，请求对方帮自己搞来小锤子。",
  "以此为契机，二人逐渐熟稔，安迪也仿佛在鱼龙混杂、罪恶横生、黑白混淆的牢狱中找到属于自己的求生之道。",
  "他利用自身的专业知识，帮助监狱管理层逃税、洗黑钱，同时凭借与瑞德的交往在犯人中间也渐渐受到礼遇。",
  "表面看来，他已如瑞德那样对那堵高墙从憎恨转变为处之泰然，但是对自由的渴望仍促使他朝着心中的希望和目标前进。",
].join("");

const LONG_COMMENT = [
  "当年的奥斯卡颁奖礼上，被如日中天的《阿甘正传》掩盖了它的光彩，而随着时间的推移，这部电影在越来越多的人们心中的地位已超越了阿甘。",
  "每当现实令我疲惫得产生无力感，翻出这张碟，就重获力量。毫无疑问，本片位列男人必看的电影前三名！",
  "回顾那一段经典台词：“有的人的羽翼是如此光辉，即使世界上最黑暗的牢狱，也无法长久地将他围困！”",
  "体制化是一个令人毛骨悚然的词，你先是恨它，然后适应它，最后离不开它。",
  "而安迪用十九年的耐心与尊严证明，希望是一件美好的事，也许是世间最美好的事，而美好的事物永不消逝。",
].join("");

const SUBJECT_MOVIE_HTML = `<!doctype html>
<html lang="zh-CN">
  <head>
    <meta charset="UTF-8" />
    <title>肖申克的救赎 (豆瓣)</title>
  </head>
  <body>
    <div id="content">
      <h1>
        <span property="v:itemreviewed">肖申克的救赎 The Shawshank Redemption</span>
        <span class="year">(1994)</span>
      </h1>
      <div id="mainpic">
        <a class="nbgnbg" href="https://movie.douban.com/subject/1292052/photos?type=R">
          <img src="https://img1.doubanio.com/view/photo/s_ratio_poster/public/p480747492.jpg" alt="肖申克的救赎" />
        </a>
      </div>
      <div id="info">
        <span class="pl">导演</span>: <a href="/celebrity/1047973/">弗兰克·德拉邦特</a><br />
        <span class="pl">编剧</span>: <a href="/celebrity/1013799/">弗兰克·德拉邦特</a> / <a href="/celebrity/1000868/">斯蒂芬·金</a><br />
        <span class="pl">主演</span>: <a href="/celebrity/1054534/">蒂姆·罗宾斯</a> / <a href="/celebrity/1054446/">摩根·弗里曼</a><br />
        <span class="pl">类型</span>: <span property="v:genre">剧情</span> / <span property="v:genre">犯罪</span><br />
        <span class="pl">制片国家/地区</span>: 美国<br />
        <span class="pl">语言</span>: 英语<br />
        <span class="pl">上映日期</span>: <span property="v:initialReleaseDate">1994-09-10(多伦多电影节)</span><br />
        <span class="pl">片长</span>: <span property="v:runtime">142分钟</span><br />
        <span class="pl">又名</span>: 月黑高飞(港) / 刺激1995(台)<br />
        <span class="pl">IMDb</span>: tt0111161<br />
      </div>
      <div id="interest_sectl">
        <strong class="ll rating_num" property="v:average">9.7</strong>
        <a href="comments" class="rating_people"><span property="v:votes">3120000</span>人评价</a>
        <div class="ratings-on-weight">
          <div class="item"><span class="stars5 starstop">5星</span><span class="rating_per">85.4%</span></div>
          <div class="item"><span class="stars4 starstop">4星</span><span class="rating_per">13.1%</span></div>
          <div class="item"><span class="stars3 starstop">3星</span><span class="rating_per">1.3%</span></div>
          <div class="item"><span class="stars2 starstop">2星</span><span class="rating_per">0.1%</span></div>
          <div class="item"><span class="stars1 starstop">1星</span><span class="rating_per">0.1%</span></div>
        </div>
      </div>
      <div id="interest_sect_level" class="clearfix">
        <a href="https://www.douban.com/accounts/login" class="j a_show_login colbutt ll"><span>想看</span></a>
        <a href="https://www.douban.com/accounts/login" class="j a_show_login colbutt ll"><span>看过</span></a>
      </div>
      <div class="related-info">
        <span property="v:summary">${LONG_SUMMARY}</span>
      </div>
      <div id="celebrities">
        <ul class="celebrities-list">
          <li class="celebrity">
            <a href="https://www.douban.com/personage/27224733/">
              <div class="avatar" style="background-image: url(https://img1.doubanio.com/view/celebrity/raw/public/p17525.jpg)"></div>
            </a>
            <div class="info">
              <span class="name"><a href="https://www.douban.com/personage/27224733/">蒂姆·罗宾斯</a></span>
              <span class="role">饰 安迪</span>
            </div>
          </li>
          <li class="celebrity">
            <a href="https://www.douban.com/personage/27259656/">
              <div class="avatar" style="background-image: url(https://img1.doubanio.com/view/celebrity/raw/public/p34642.jpg)"></div>
            </a>
            <div class="info">
              <span class="name"><a href="https://www.douban.com/personage/27259656/">摩根·弗里曼</a></span>
              <span class="role">饰 瑞德</span>
            </div>
          </li>
        </ul>
      </div>
      <div id="related-pic">
        <ul class="related-pic-bd">
          <li class="label-trailer">
            <a class="related-pic-video" href="https://movie.douban.com/trailer/123456/" title="预告片" style="background-image: url(https://img1.doubanio.com/img/trailer/medium/p123456.jpg)"></a>
          </li>
          <li>
            <a href="https://movie.douban.com/photos/photo/2001/">
              <img src="https://img1.doubanio.com/view/photo/sqxs/public/p480747492.jpg" alt="剧照1" />
            </a>
          </li>
          <li>
            <a href="https://movie.douban.com/photos/photo/2002/">
              <img src="https://img1.doubanio.com/view/photo/sqxs/public/p480747493.jpg" alt="剧照2" />
            </a>
          </li>
        </ul>
      </div>
      <div class="recommendations-bd">
        <dl>
          <dt><a href="https://movie.douban.com/subject/1291546/"><img src="https://img1.doubanio.com/view/photo/s_ratio_poster/public/p2561716440.jpg" alt="霸王别姬" /></a></dt>
          <dd><a href="https://movie.douban.com/subject/1291546/">霸王别姬</a></dd>
        </dl>
        <dl>
          <dt><a href="https://movie.douban.com/subject/1292720/"><img src="https://img1.doubanio.com/view/photo/s_ratio_poster/public/p2372307693.jpg" alt="阿甘正传" /></a></dt>
          <dd><a href="https://movie.douban.com/subject/1292720/">阿甘正传</a></dd>
        </dl>
      </div>
      <div id="comments-section">
        <div class="mod-hd"><h2>短评 · · · · · · (<a href="https://movie.douban.com/subject/1292052/comments?status=P">全部 451200 条</a>)</h2></div>
        <div id="hot-comments">
          <div class="comment-item" data-cid="100001">
            <div class="avatar"><a href="https://www.douban.com/people/user1/"><img src="https://img1.doubanio.com/icon/u1.jpg" /></a></div>
            <div class="comment">
              <h3>
                <span class="comment-vote"><span class="votes vote-count">12854</span><a class="j a_show_login">有用</a></span>
                <span class="comment-info">
                  <a href="https://www.douban.com/people/user1/">影迷甲</a>
                  <span class="allstar50 rating" title="力荐"></span>
                  <span class="comment-time" title="2024-01-15 20:00:00">2024-01-15</span>
                </span>
              </h3>
              <p class="comment-content"><span class="short">${LONG_COMMENT}</span></p>
            </div>
          </div>
          <div class="comment-item" data-cid="100002">
            <div class="avatar"><a href="https://www.douban.com/people/user2/"><img src="https://img1.doubanio.com/icon/u2.jpg" /></a></div>
            <div class="comment">
              <h3>
                <span class="comment-vote"><span class="votes vote-count">642</span><a class="j a_show_login">有用</a></span>
                <span class="comment-info">
                  <a href="https://www.douban.com/people/user2/">影迷乙</a>
                  <span class="allstar50 rating" title="力荐"></span>
                  <span class="comment-time" title="2024-02-01 12:00:00">2024-02-01</span>
                </span>
              </h3>
              <p class="comment-content"><span class="short">希望是一件美好的事。</span></p>
            </div>
          </div>
        </div>
      </div>
      <section class="reviews mod movie-content">
        <header><h2>影评 · · · · · · (<a href="reviews">全部 14200 条</a>)</h2></header>
        <div class="review-list">
          <div class="main review-item" id="900001">
            <header class="main-hd">
              <a class="avator" href="https://www.douban.com/people/critic1/"><img src="https://img1.doubanio.com/icon/u9.jpg" /></a>
              <a class="name" href="https://www.douban.com/people/critic1/">资深影评人</a>
              <span class="allstar50 main-title-rating" title="力荐"></span>
              <span class="main-meta">2024-03-10 18:00:00</span>
            </header>
            <div class="main-bd">
              <h2><a href="https://movie.douban.com/review/900001/">高墙内外的自由寓言</a></h2>
              <div class="review-short"><div class="short-content">关于希望与救赎的长篇影评摘要。</div></div>
              <div class="action">
                <a class="action-btn up"><span>320</span></a>
                <a class="action-btn down"><span>4</span></a>
              </div>
            </div>
          </div>
        </div>
      </section>
      <div class="mod">
        <ul class="award">
          <li><a href="https://movie.douban.com/awards/oscar/67/">第67届奥斯卡金像奖</a></li>
          <li>最佳影片(提名)</li>
          <li><a href="https://www.douban.com/personage/27224733/">妮基·马文</a></li>
        </ul>
      </div>
      <div class="gray_ad">
        <h2>在哪儿看这部电影</h2>
        <ul class="bs">
          <li><a class="playBtn" data-cn="爱奇艺" href="https://www.iqiyi.com/v_shawshank.html">爱奇艺视频</a></li>
        </ul>
      </div>
    </div>
  </body>
</html>`;

const SUBJECT_TV_HTML = `<!doctype html>
<html lang="zh-CN">
  <head>
    <meta charset="UTF-8" />
    <title>权力的游戏 第一季 (豆瓣)</title>
  </head>
  <body>
    <div id="content">
      <h1>
        <span property="v:itemreviewed">权力的游戏 第一季 Game of Thrones Season 1</span>
        <span class="year">(2011)</span>
      </h1>
      <div id="mainpic">
        <a class="nbgnbg" href="https://movie.douban.com/subject/3016187/photos?type=R">
          <img src="https://img1.doubanio.com/view/photo/s_ratio_poster/public/p1853142.jpg" alt="权力的游戏" />
        </a>
      </div>
      <div id="info">
        <span class="pl">导演</span>: <a href="/celebrity/1000868/">蒂莫西·范·帕腾</a><br />
        <span class="pl">编剧</span>: <a href="/celebrity/1000869/">戴维·贝尼奥夫</a> / <a href="/celebrity/1000870/">乔治·马丁</a><br />
        <span class="pl">主演</span>: <a href="/celebrity/1000871/">肖恩·宾</a> / <a href="/celebrity/1000872/">米歇尔·菲尔利</a><br />
        <span class="pl">类型</span>: <span property="v:genre">剧情</span> / <span property="v:genre">奇幻</span><br />
        <span class="pl">制片国家/地区</span>: 美国<br />
        <span class="pl">语言</span>: 英语<br />
        <span class="pl">首播</span>: 2011-04-17(美国)<br />
        <span class="pl">季数</span>: <select id="season"><option selected value="1">1</option></select><br />
        <span class="pl">集数</span>: 10<br />
        <span class="pl">单集片长</span>: 60分钟<br />
        <span class="pl">又名</span>: 冰与火之歌：权力的游戏 第一季<br />
        <span class="pl">IMDb</span>: tt0944947<br />
      </div>
      <div id="interest_sectl">
        <strong class="ll rating_num" property="v:average">9.5</strong>
        <a href="comments" class="rating_people"><span property="v:votes">580000</span>人评价</a>
      </div>
      <div id="interest_sect_level" class="clearfix">
        <a href="/do?action=do" class="colbutt ll"><span>在看</span></a>
        <a href="/do?action=wish" class="colbutt ll"><span>想看</span></a>
        <a href="/do?action=collect" class="colbutt ll"><span>看过</span></a>
      </div>
      <div class="related-info">
        <span property="v:summary">${LONG_SUMMARY}</span>
      </div>
      <div id="celebrities">
        <ul class="celebrities-list">
          <li class="celebrity">
            <a href="https://www.douban.com/personage/27224733/">
              <div class="avatar" style="background-image: url(https://img1.doubanio.com/view/celebrity/raw/public/p17525.jpg)"></div>
            </a>
            <div class="info">
              <span class="name"><a href="https://www.douban.com/personage/27224733/">彼特·丁拉基</a></span>
              <span class="role">饰 提利昂</span>
            </div>
          </li>
        </ul>
      </div>
      <div id="related-pic">
        <ul class="related-pic-bd">
          <li class="label-trailer">
            <a class="related-pic-video" href="https://movie.douban.com/trailer/3016187/" title="第一季预告片" style="background-image: url(https://img1.doubanio.com/img/trailer/medium/p3016187.jpg)"></a>
          </li>
          <li><a href="https://movie.douban.com/photos/photo/3001/"><img src="https://img1.doubanio.com/view/photo/sqxs/public/p1853142.jpg" alt="剧照" /></a></li>
        </ul>
      </div>
      <div class="recommendations-bd">
        <dl>
          <dt><a href="https://movie.douban.com/subject/6552882/"><img src="https://img1.doubanio.com/view/photo/s_ratio_poster/public/p1853143.jpg" alt="权力的游戏 第二季" /></a></dt>
          <dd><a href="https://movie.douban.com/subject/6552882/">权力的游戏 第二季</a></dd>
        </dl>
      </div>
      <div id="comments-section">
        <div id="hot-comments">
          <div class="comment-item" data-cid="200001">
            <div class="avatar"><a href="https://www.douban.com/people/tvfan/"><img src="https://img1.doubanio.com/icon/u3.jpg" /></a></div>
            <div class="comment">
              <h3>
                <span class="comment-vote"><span class="votes vote-count">8200</span><a class="j a_show_login">有用</a></span>
                <span class="comment-info">
                  <a href="https://www.douban.com/people/tvfan/">剧迷丙</a>
                  <span class="allstar50 rating" title="力荐"></span>
                  <span class="comment-time" title="2024-04-01 12:00:00">2024-04-01</span>
                </span>
              </h3>
              <p class="comment-content"><span class="short">${LONG_COMMENT}</span></p>
            </div>
          </div>
        </div>
      </div>
      <div class="mod">
        <ul class="award">
          <li><a href="https://movie.douban.com/awards/emmy/63/">第63届黄金时段艾美奖</a></li>
          <li>剧情类最佳男配角</li>
          <li><a href="https://www.douban.com/personage/27224733/">彼特·丁拉基</a></li>
        </ul>
      </div>
      <div class="gray_ad">
        <h2>在哪儿看这部剧集</h2>
        <ul class="bs">
          <li><a class="playBtn" data-cn="腾讯视频" data-source="0" href="https://v.qq.com/x/cover/got.html">腾讯视频</a></li>
          <li><a class="playBtn" data-cn="爱奇艺" data-source="1" href="https://www.iqiyi.com/v_got.html">爱奇艺</a></li>
        </ul>
        <script>
          var sources = [];
          sources[0] = [{ play_link: "https://v.qq.com/x/cover/got.html" }];
          sources[1] = [{ play_link: "https://www.iqiyi.com/v_got.html" }];
        </script>
      </div>
    </div>
  </body>
</html>`;

const PEOPLE_PROFILE_HTML = `<!doctype html>
<html lang="zh-CN">
  <head>
    <meta charset="UTF-8" />
    <title>测试影迷的个人主页 (豆瓣)</title>
  </head>
  <body>
    <div id="wrapper">
      <div id="content">
        <div id="db-usr-profile">
          <div class="pic"><a href="/people/184621143/"><img src="https://img1.doubanio.com/icon/up184621143.jpg" alt="测试影迷" /></a></div>
          <div class="info">
            <h1>
              测试影迷
              <div id="edit_signature">
                <span id="display">热爱电影与阅读</span>
                <span id="edi">(<a class="sign-text" href="#">修改</a>)</span>
                <form action="/j/people/184621143/edit_signature" method="post">
                  <input type="hidden" name="ck" value="e2eCk" />
                </form>
              </div>
            </h1>
            <ul>
              <li><a href="https://www.douban.com/people/184621143/">主页</a></li>
              <li><a href="https://www.douban.com/settings/">设置</a></li>
            </ul>
          </div>
        </div>
        <div id="profile">
          <div class="basic-info">
            <img class="userface" src="https://img1.doubanio.com/icon/up184621143.jpg" alt="测试影迷" />
            <div class="user-info">
              <div class="pl">184621143<br />2018-09-01加入</div>
            </div>
            <div class="user-intro">
              <span id="intro_display">长期记录观影笔记与年度十佳片单。</span>
              <form action="/j/people/184621143/edit_intro" method="post"></form>
            </div>
          </div>
        </div>
        <div id="photo"><a href="/photos/album/upload">发照片 / 相册</a></div>
        <div id="movie" class="sort">
          <h2>我看 · · · · · · (<span class="pl"><a href="https://movie.douban.com/people/184621143/collect">120部看过</a> / <a href="https://movie.douban.com/people/184621143/wish">45部想看</a></span>)</h2>
          <div class="substatus">看过</div>
          <ul>
            <li class="aob"><a href="https://movie.douban.com/subject/1292052/" title="肖申克的救赎"><img src="https://img1.doubanio.com/view/photo/s_ratio_poster/public/p480747492.jpg" alt="肖申克的救赎" /></a></li>
            <li class="aob"><a href="https://movie.douban.com/subject/1291546/" title="霸王别姬"><img src="https://img1.doubanio.com/view/photo/s_ratio_poster/public/p2561716440.jpg" alt="霸王别姬" /></a></li>
          </ul>
        </div>
      </div>
    </div>
  </body>
</html>`;

const TRAILER_PAGE_HTML = `<!doctype html>
<html>
  <head>
    <script type="application/ld+json">
      {"@context":"https://schema.org","@type":"VideoObject","name":"肖申克的救赎 预告片","embedUrl":"https://vt1.doubanio.com/trailer-123456.mp4"}
    </script>
  </head>
  <body><div id="content"><h1>预告片</h1></div></body>
</html>`;

const COMMENTS_DRAWER_HTML = `<main id="content">
  <h1>肖申克的救赎的短评</h1>
  <ul class="CommentTabs"><li class="is-active">看过(451200)</li></ul>
  <div class="Comments-sortby"><span>热门</span><a href="?sort=time&amp;status=P">最新</a></div>
  <div id="comments">
    <div class="comment-item" data-cid="100001">
      <div class="comment-info"><a href="https://www.douban.com/people/user1/">影迷甲</a>
        <span class="allstar50 rating"></span><time class="comment-time">2024-01-15</time>
      </div>
      <div class="comment-content"><span class="short">${LONG_COMMENT}</span></div>
      <span class="vote-count">12854</span><a class="vote-comment">有用</a>
    </div>
  </div>
</main>`;

const REVIEWS_DRAWER_HTML = `<main id="content">
  <h1>肖申克的救赎的影评 (14200)</h1>
  <div class="review-list">
    <div class="main review-item" id="900001">
      <header class="main-hd">
        <a class="name" href="https://www.douban.com/people/critic1/">资深影评人</a>
        <span class="allstar50 main-title-rating"></span>
        <span class="main-meta">2024-03-10</span>
      </header>
      <div class="main-bd">
        <h2><a href="https://movie.douban.com/review/900001/">高墙内外的自由寓言</a></h2>
        <div class="review-short"><div class="short-content">关于希望与救赎的长篇影评摘要。</div></div>
      </div>
    </div>
  </div>
</main>`;

const SUGGEST_RESPONSE = [
  {
    episode: "",
    id: "1292052",
    img: "https://img1.doubanio.com/view/photo/s_ratio_poster/public/p480747492.jpg",
    sub_title: "The Shawshank Redemption",
    title: "肖申克的救赎",
    type: "movie",
    url: "https://movie.douban.com/subject/1292052/",
    year: "1994",
  },
];

const FIXTURE_DOCUMENTS: Record<string, string> = {
  "https://movie.douban.com/": MOVIE_HOME_HTML,
  "https://movie.douban.com/subject/1292052/": SUBJECT_MOVIE_HTML,
  "https://movie.douban.com/subject/3016187/": SUBJECT_TV_HTML,
  "https://www.douban.com/people/184621143/": PEOPLE_PROFILE_HTML,
  "https://www.douban.com/personage/27224733/": PERSONAGE_HTML,
};

const fulfillHtml = (route: Route, body: string): Promise<void> =>
  route.fulfill({
    body,
    contentType: "text/html; charset=utf-8",
    status: 200,
  });

const installFixtureRoutes = async (
  context: BrowserContext,
  scenario: Scenario
): Promise<void> => {
  await context.route("**/*", async (route) => {
    const request = route.request();
    const requestUrl = request.url();
    const resourceType = request.resourceType();

    if (resourceType === "image") {
      await route.fulfill({
        body: STUB_PNG,
        contentType: "image/png",
        status: 200,
      });
      return;
    }

    if (resourceType === "media" || requestUrl.endsWith(".mp4")) {
      await route.fulfill({
        body: Buffer.alloc(64),
        contentType: "video/mp4",
        status: 200,
      });
      return;
    }

    const url = new URL(requestUrl);
    const exactDoc = FIXTURE_DOCUMENTS[requestUrl];
    if (exactDoc && resourceType === "document") {
      await fulfillHtml(route, exactDoc);
      return;
    }

    if (url.pathname.startsWith("/trailer/")) {
      await fulfillHtml(route, TRAILER_PAGE_HTML);
      return;
    }

    if (url.pathname.endsWith("/comments")) {
      await fulfillHtml(route, COMMENTS_DRAWER_HTML);
      return;
    }

    if (url.pathname.endsWith("/reviews")) {
      await fulfillHtml(route, REVIEWS_DRAWER_HTML);
      return;
    }

    if (url.pathname === "/j/subject_abstract") {
      return route.fulfill({ json: { r: 1 } });
    }
    if (url.pathname === "/j/subject_suggest") {
      await route.fulfill({ json: SUGGEST_RESPONSE, status: 200 });
      return;
    }

    if (url.pathname === "/j/comment/vote") {
      await route.fulfill({ json: { count: 12_855, r: 0 }, status: 200 });
      return;
    }

    if (
      url.origin === "https://m.douban.com" &&
      /^\/rexxar\/api\/v2\/subject\/recent_hot\/(?:movie|tv)$/u.test(
        url.pathname
      )
    ) {
      await route.fulfill({
        headers: {
          "access-control-allow-credentials": "true",
          "access-control-allow-origin": new URL(scenario.url).origin,
        },
        json: { items: [] },
        status: 200,
      });
      return;
    }

    await route.abort();
  });
};

export { installFixtureRoutes, STUB_PNG };
