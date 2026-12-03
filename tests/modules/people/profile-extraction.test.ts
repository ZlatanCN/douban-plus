import { describe, expect, it } from "vitest";

import {
  buildBioLinesFromText,
  detectMediaForm,
  isDoubanDefaultCover,
  unwrapDoubanLink2,
} from "@/modules/people/domain";
import { extractPeopleProfile } from "@/modules/people/extract/profile";

import { createTestDoc } from "../../helpers/doc";

const UNSAFE_JS_URL = ["javascript", "void(0)"].join(":");
const UNSAFE_ENCODED_URL =
  "https://www.douban.com/link2/?url=javascript%3Aalert(1)";

const STRANGER_HTML = `
  <div id="wrapper">
    <div id="content">
      <div class="grid-16-8 clearfix">
        <div class="article">
          <div id="db-usr-profile" class="clearfix">
            <div class="pic">
              <a href="https://www.douban.com/people/BloodzBoi/">
                <img src="https://img9.doubanio.com/icon/u54654285-86.jpg" alt="血男孩" />
              </a>
            </div>
            <div class="info">
              <h1>
                血男孩
                <div class="signature_display pl">full time digger</div>
              </h1>
              <ul>
                <li><a href="https://www.douban.com/people/BloodzBoi/">血男孩的主页</a></li>
                <li><a href="https://www.douban.com/people/BloodzBoi/statuses">广播</a></li>
              </ul>
            </div>
          </div>

          <div id="common" class="mod">
            <h2>我和血男孩共同的喜好(39) · · · · · ·</h2>
            <div class="list-s">
              <ul>
                <li>
                  <a href="https://movie.douban.com/subject/6981153/" title="爱尔兰人&#10;&#10;爱尔兰人 / 爱尔兰杀手(港)">
                    <img src="https://img9.doubanio.com/view/photo/s_ratio_poster/public/p2568902055.webp" />
                  </a>
                </li>
                <li>
                  <a href="https://movie.douban.com/subject/1307106/" title="无间道2">
                    <img src="https://img3.doubanio.com/view/photo/s_ratio_poster/public/p958008320.webp" />
                  </a>
                </li>
              </ul>
            </div>
          </div>

          <div id="movie" class="mod">
            <h2>血男孩的电影 · · · · · · (<span class="pl"><a href="https://movie.douban.com/people/BloodzBoi/collect">1685部看过</a> · <a href="/people/54654285/subject_doulists/movie">3个片单</a></span>)</h2>
            <div class="obssin">
              <div class="substatus">看过</div>
              <ul>
                <li class="aob">
                  <a href="https://movie.douban.com/subject/39087804/" title="Behind the Green Ring">
                    <img src="https://asset.doubanio.com/cuphead/movie-static/pics/movie_default_large.png" />
                  </a>
                </li>
                <li class="aob">
                  <a href="https://movie.douban.com/subject/4729738/" title="无耻之徒(美版) 第一季&#10;&#10;Shameless Season 1">
                    <img src="https://img9.doubanio.com/view/photo/s_ratio_poster/public/p720637855.webp" />
                  </a>
                </li>
              </ul>
            </div>
          </div>

          <div id="music" class="mod">
            <h2>血男孩的音乐 · · · · · · (<span class="pl"><a href="https://music.douban.com/people/BloodzBoi/wish">338张想听</a> · <a href="https://music.douban.com/people/BloodzBoi/collect">8201张听过</a></span>)</h2>
            <div class="obssin">
              <div class="substatus">想听</div>
              <ul>
                <li class="aob">
                  <a href="https://music.douban.com/subject/39085756/" title="dBridge - Curiosity Clicks">
                    <img src="https://img3.doubanio.com/view/subject/m/public/s35729000.webp" />
                  </a>
                </li>
              </ul>
            </div>
            <div class="obssin">
              <div class="substatus">听过</div>
              <ul>
                <li class="aob">
                  <a href="https://music.douban.com/subject/39099430/" title="Various Artists - WHO (REMIXES)">
                    <img src="https://img3.doubanio.com/view/subject/m/public/s35737567.webp" />
                  </a>
                </li>
              </ul>
            </div>
          </div>

          <div id="doulist" class="mod">
            <h2>血男孩的豆列 · · · · · · (<span class="pl"><a href="https://www.douban.com/people/BloodzBoi/doulists/">创建12</a> · <a href="https://www.douban.com/people/BloodzBoi/doulists/collect">关注2</a></span>)</h2>
            <ul>
              <li>
                <a href="https://www.douban.com/doulist/164939317/">釜山国际电影节2026 - 我要看的 (12)</a>
              </li>
              <li>
                <a href="https://www.douban.com/doulist/163435569/">血男孩的二零二六年度最佳</a> <span class="pl">(5)</span>
              </li>
            </ul>
          </div>

          <div id="review" class="mod">
            <h2>血男孩的评论 · · · · · · (<span class="pl"><a href="https://www.douban.com/people/BloodzBoi/reviews">评论48</a></span>)</h2>
            <ul class="tlst clearfix">
              <li class="nlst">
                <h3><a href="https://movie.douban.com/review/17863070/" title="首映，@CGV Yongsan I-Park Mall 首尔">首映，@CGV Yongsan I-Park Mall 首尔</a></h3>
              </li>
              <li class="ilst">
                <a href="https://movie.douban.com/subject/37154591/" title="泥面人">
                  <img src="https://img2.doubanio.com/view/photo/s_ratio_poster/public/p2937582871.webp" alt="泥面人" />
                </a>
              </li>
              <li class="clst">
                <span class="starb"><a href="https://www.douban.com/people/BloodzBoi/">血男孩</a> 评论: <a href="https://movie.douban.com/subject/37154591/">Clayface</a></span>
                <span class="allstar40" title="推荐"></span>
                <div class="review-short">DC居然在商业院线里给出了我今年最好的观看体验之一 <a href="https://movie.douban.com/review/17863070/">(27回应)</a></div>
              </li>
            </ul>
          </div>

          <div id="podcasts" class="mod">
            <h2>血男孩的播客 · · · · · · (<span class="pl"><a href="https://www.douban.com/people/54654285/podcasts">已订阅1个</a></span>)</h2>
            <ul>
              <li>
                <a href="https://www.douban.com/podcast/38523340/" title="坏蛋调频">
                  <img src="https://img9.doubanio.com/lpic/s35538314.jpg" />
                </a>
              </li>
            </ul>
          </div>
        </div>

        <div class="aside">
          <div id="profile">
            <div class="infobox">
              <div class="bd">
                <img class="userface" src="https://img9.doubanio.com/icon/ul54654285-86.webp" alt="" />
                <div class="user-info">
                  常居:&nbsp;<a href="https://beijing.douban.com/">北京</a><br />
                  <div class="pl">
                    54654285 (BloodzBoi)<br />
                    2011-09-26加入<br />
                    IP属地：北京
                  </div>
                </div>
                <div class="user-intro">
                  <div id="intro_display">
                    你好，我叫血男孩<br />
                    Letterboxd · <a href="https://www.douban.com/link2/?type=redir&vendor=from_people_intro&url=https%3A%2F%2Fboxd.it%2FcllKb&link2key=abc">https://boxd.it/cllKb</a><br />
                    Bad · <a href="${UNSAFE_ENCODED_URL}">bad-link</a>
                  </div>
                </div>
                <div class="user-opt">
                  <a class="j a_add_contact" href="#">关注此人</a>
                  <a href="https://www.douban.com/doumail/write?to=54654285">发豆邮</a>
                </div>
              </div>
            </div>
          </div>

          <div id="book" class="mod">
            <h2>血男孩的书 · · · · · · (<span class="pl"><a href="https://book.douban.com/people/BloodzBoi/wish">28本想读</a> · <a href="https://book.douban.com/people/BloodzBoi/collect">28本读过</a></span>)</h2>
            <div class="sub-title">想读</div>
            <ul class="mbt">
              <li><a href="https://book.douban.com/subject/1082586/">厨室机密</a></li>
              <li><a href="https://book.douban.com/subject/21792275/">Get Jiro</a></li>
            </ul>
            <div class="sub-title">读过</div>
            <ul class="mbt">
              <li><a href="https://book.douban.com/subject/5993314/">安吉拉·卡特的精怪故事集</a></li>
            </ul>
          </div>

          <div id="game" class="mod">
            <h2>血男孩的游戏 · · · · · · (<span class="pl"><a href="https://www.douban.com/people/54654285/games?action=do">在玩1</a> · <a href="https://www.douban.com/people/54654285/games?action=wish">想玩13</a> · <a href="https://www.douban.com/people/54654285/games?action=collect">玩过273</a></span>)</h2>
            <div class="sub-title">在玩</div>
            <ul class="mbt">
              <li><a href="https://www.douban.com/game/36090797/">足球经理2023</a></li>
            </ul>
            <div class="sub-title">想玩</div>
            <ul class="mbt">
              <li><a href="https://www.douban.com/game/35494599/">不朽 IMMORTALITY</a></li>
            </ul>
          </div>

          <div id="note" class="mod">
            <h2>血男孩的日记 · · · · · · (<span class="pl"><a href="https://www.douban.com/people/BloodzBoi/notes">全部</a></span>)</h2>
            <div class="note-item">
              <h3><a href="https://www.douban.com/note/876325659/">前几天去了釜山电影节</a></h3>
              <span class="pl">2025-10-02 23:36:59</span>
              <div class="note">第一次出国看电影 <a href="https://www.douban.com/note/876325659/#comments">(7回应)</a></div>
            </div>
          </div>

          <div id="statuses" class="mod">
            <h2>血男孩的广播 · · · · · · (<span class="pl"><a href="/people/BloodzBoi/statuses">全部</a></span>)</h2>
            <div class="status-item" data-sid="10161181076">
              <div class="bd">
                <div class="text">
                  <a href="https://www.douban.com/people/BloodzBoi/">血男孩</a> 听过 <a href="https://music.douban.com/subject/39099430/">WHO (REMIXES)</a>
                  <span class="allstar40"></span>
                </div>
                <blockquote><p>这张混音选曲太狠了</p></blockquote>
                <div class="actions">
                  <span class="created_at"><a href="https://www.douban.com/people/54654285/status/10161181076/">今天凌晨</a></span>
                  <a class="btn btn-like" href="#">赞 (1)</a>
                </div>
              </div>
            </div>
          </div>

          <div id="board" class="mod">
            <h2>留言板 · · · · · · (<span class="pl"><a href="https://www.douban.com/people/BloodzBoi/board">全部</a></span>)</h2>
            <ul id="comments">
              <li class="comment-item" data-cid="44052041">
                <div class="pic"><a href="https://www.douban.com/people/130820294/"><img src="https://img9.doubanio.com/icon/up130820294-34.webp" /></a></div>
                <div class="content">
                  <div class="author"><a href="https://www.douban.com/people/130820294/">ucmg</a>: 李和鑫你回来</div>
                  <span class="pl">03-09 23:04 内蒙古</span>
                </div>
              </li>
            </ul>
          </div>

          <div id="friend" class="mod">
            <h2>血男孩的关注 · · · · · · (<span class="pl"><a href="https://www.douban.com/people/BloodzBoi/contacts">成员13</a></span>)</h2>
            <dl class="obu">
              <dt><a href="https://www.douban.com/people/121368647/"><img src="https://img9.doubanio.com/icon/up121368647-4.webp" /></a></dt>
              <dd><a href="https://www.douban.com/people/121368647/">伤心日记本</a></dd>
            </dl>
          </div>
          <p class="rev-link"><a href="https://www.douban.com/people/BloodzBoi/rev_contacts">&gt;&nbsp;血男孩被7554人关注</a></p>

          <div id="apps" class="mod">
            <h2>血男孩的移动应用 · · · · · · (<span class="pl"><a href="https://www.douban.com/people/54654285/apps?action=collect">用过12</a></span>)</h2>
            <ul>
              <li><a href="https://www.douban.com/app/26771167/">胶流 (iPhone / iPad)</a></li>
            </ul>
          </div>

          <div id="event" class="mod">
            <h2>血男孩的同城活动 · · · · · · (<span class="pl"><a href="https://www.douban.com/location/people/BloodzBoi/events/wish">1个感兴趣</a></span>)</h2>
            <ul>
              <li><a href="https://www.douban.com/event/17269447/">英国Dubstep鬼才Pinch</a></li>
            </ul>
          </div>

          <div id="minisite" class="mod">
            <h2>血男孩关注的小站 · · · · · ·</h2>
            <ul>
              <li><a href="https://site.douban.com/BloodzBoi/">Bloodz Boi</a></li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  </div>
`;

const SELF_HTML = `
  <div id="wrapper">
    <div id="content">
      <div class="grid-16-8 clearfix">
        <div class="article">
          <div id="db-usr-profile" class="clearfix">
            <div class="pic">
              <a href="https://www.douban.com/people/184621143/">
                <img src="https://img3.doubanio.com/icon/user_normal.jpg" alt="窑山村霸" />
              </a>
            </div>
            <div class="info">
              <h1>
                窑山村霸
                <div id="edit_signature" class="j a_edit_signature edtext pl">
                  <span id="display" style="display: inline;"></span>
                  <span id="edi" style="display: inline">(<a class="sign-text" href="#">添加签名档</a>)</span>
                  <form style="display: none;" action="/j/people/184621143/edit_signature" name="edit_sign" method="post">
                    <input type="hidden" name="ck" value="1LbU" />
                    <input name="signature" type="text" maxlength="30" value="" />
                  </form>
                </div>
              </h1>
              <ul>
                <li><a href="https://www.douban.com/settings/">设置</a></li>
              </ul>
            </div>
          </div>

          <div id="movie" class="mod">
            <h2>我看 · · · · · · (<span class="pl"><a href="https://movie.douban.com/mine?status=wish">73部想看</a> · <a href="https://movie.douban.com/mine?status=collect">484部看过</a></span>)</h2>
            <div class="obssin">
              <div class="substatus">看过</div>
              <ul>
                <li class="aob">
                  <a href="https://movie.douban.com/subject/1292262/" title="美国往事">
                    <img src="https://img9.doubanio.com/view/photo/s_ratio_poster/public/p477229647.webp" />
                  </a>
                </li>
                <li class="aob">
                  <a href="https://movie.douban.com/subject/36300000/" title="人生复本 第二季">
                    <img src="https://img3.doubanio.com/view/photo/s_ratio_poster/public/p2910000000.webp" />
                  </a>
                </li>
              </ul>
            </div>
          </div>

          <div id="note" class="mod">
            <h2>我的日记 · · · · · · (<span class="pl"><a href="https://www.douban.com/mine/notes">全部</a></span>)</h2>
            <a href="https://www.douban.com/note/create">+写日记</a>
          </div>

          <div id="photo" class="mod">
            <h2>我的相册 · · · · · · (<span class="pl"><a href="https://www.douban.com/people/184621143/photos">创建0</a> · <a href="https://www.douban.com/people/184621143/album/collect">关注0</a></span>)</h2>
            <a href="https://www.douban.com/photos/album/upload">+发照片</a>
          </div>

          <div id="review" class="mod"></div>

          <div id="board" class="mod">
            <h2>留言板 · · · · · · (<span class="pl"><a href="/mine/board">全部</a></span>)</h2>
            <form name="bpform" method="post">
              <input type="hidden" name="ck" value="1LbU" />
              <textarea name="bp_text"></textarea>
              <input type="submit" name="bp_submit" value=" 留言 " />
            </form>
          </div>
        </div>

        <div class="aside">
          <div id="profile">
            <div class="infobox">
              <div class="bd">
                <img class="userface" src="https://img3.doubanio.com/icon/user_normal.jpg" alt="" />
                <div class="user-info">
                  <div class="pl">
                    184621143<br />
                    2018-09-16加入<br />
                    IP属地：广东
                  </div>
                </div>
                <div class="user-intro">
                  <span id="intro_display">狠话太逼真 ( <a href="#">编辑</a> )</span>
                  <form action="/j/people/184621143/edit_intro">
                    <textarea name="intro">狠话太逼真</textarea>
                  </form>
                </div>
              </div>
            </div>
          </div>

          <div id="doulist" class="mod">
            <h2>我的豆列 · · · · · · (<span class="pl"><a href="https://www.douban.com/people/184621143/doulists/">全部3</a></span>)</h2>
            <a href="https://www.douban.com/doulist/new">＋创建豆列</a>
            <ul>
              <li><a href="https://www.douban.com/doulist/165395341/">我的 2026 十佳剧集 (10)</a></li>
            </ul>
          </div>

          <div id="statuses" class="mod">
            <h2>我的广播 · · · · · · (<span class="pl"><a href="/people/184621143/statuses">全部</a></span>)</h2>
            <div class="status-item" data-sid="10161193001">
              <div class="bd">
                <div class="text">
                  <a href="https://www.douban.com/people/184621143/">窑山村霸</a> 看过 <a href="https://movie.douban.com/subject/1292262/">美国往事</a>
                  <span class="allstar40"></span>
                </div>
                <blockquote><p>美国人的美国梦只是黄粱一梦</p></blockquote>
                <div class="actions">
                  <span class="created_at"><a href="https://www.douban.com/people/184621143/status/10161193001/">今天凌晨</a></span>
                  <a class="btn btn-del" href="#">删除</a>
                </div>
              </div>
            </div>
          </div>

          <div id="friend" class="mod">
            <h2>我的关注 · · · · · · (<span class="pl"><a href="https://www.douban.com/contacts/list">成员3</a></span>)</h2>
            <dl class="obu">
              <dt><a href="https://www.douban.com/people/295576696/"><img src="https://img3.doubanio.com/icon/up295576696-2.webp" /></a></dt>
              <dd><a href="https://www.douban.com/people/295576696/">Pray</a></dd>
            </dl>
          </div>
          <p class="rev-link"><a href="/people/184621143/rev_contacts">&gt;&nbsp;被3人关注</a></p>

          <div id="group" class="mod">
            <h2>我常去的小组(4) · · · · · ·</h2>
            <dl class="ob">
              <dt><a href="https://www.douban.com/group/629794/"><img src="https://img3.doubanio.com/view/group/sqxs/public/81a52f6d19ee489.webp" /></a></dt>
              <dd><a href="https://www.douban.com/group/629794/">韩剧</a></dd>
            </dl>
          </div>
        </div>
      </div>
    </div>
  </div>
`;

describe("people domain helpers", () => {
  it("detects Douban default placeholder covers and avatars", () => {
    expect(
      isDoubanDefaultCover(
        "https://asset.doubanio.com/cuphead/movie-static/pics/movie_default_large.png"
      )
    ).toBeTruthy();
    expect(
      isDoubanDefaultCover("https://img3.doubanio.com/icon/user_normal.jpg")
    ).toBeTruthy();
    expect(
      isDoubanDefaultCover(
        "https://img9.doubanio.com/view/photo/s_ratio_poster/public/p720637855.webp"
      )
    ).toBeFalsy();
  });

  it("detects TV series vs movies from title patterns", () => {
    expect(detectMediaForm("无耻之徒(美版) 第一季")).toBe("series");
    expect(detectMediaForm("人生复本 第二季")).toBe("series");
    expect(detectMediaForm("The Bear Season 3")).toBe("series");
    expect(detectMediaForm("美国往事")).toBe("movie");
  });

  it("unwraps Douban link2 redirect URLs safely and rejects unsafe schemes", () => {
    expect(
      unwrapDoubanLink2(
        "https://www.douban.com/link2/?type=redir&vendor=from_people_intro&url=https%3A%2F%2Fboxd.it%2FcllKb&link2key=abc"
      )
    ).toBe("https://boxd.it/cllKb");
    expect(unwrapDoubanLink2(UNSAFE_ENCODED_URL)).toBeNull();
    expect(unwrapDoubanLink2(UNSAFE_JS_URL)).toBeNull();
  });
});

describe(extractPeopleProfile, () => {
  it("keeps foreign movie names and suppresses native alias lists", () => {
    const { doc, cleanup } = createTestDoc(STRANGER_HTML, "/people/BloodzBoi/");
    const profile = extractPeopleProfile(doc);
    const movieItems = profile?.shelves
      .find(({ kind }) => kind === "movie")
      ?.states.flatMap(({ items }) => items);

    expect(profile?.common?.items[0]).toMatchObject({
      subtitle: null,
      title: "爱尔兰人",
    });
    expect(
      movieItems?.find(({ title }) => title.startsWith("无耻之徒"))
    ).toMatchObject({ subtitle: "Shameless Season 1" });
    cleanup();
  });

  it("returns null when #db-usr-profile or #profile is missing", () => {
    const missingProfile = createTestDoc(
      '<div id="wrapper"><div id="db-usr-profile"><div class="info"><h1>测试</h1></div></div></div>',
      "/people/123/"
    );
    const missingHeader = createTestDoc(
      '<div id="wrapper"><div id="profile"><div class="user-info">123</div></div></div>',
      "/people/123/"
    );

    expect(extractPeopleProfile(missingProfile.doc)).toBeNull();
    expect(extractPeopleProfile(missingHeader.doc)).toBeNull();

    missingProfile.cleanup();
    missingHeader.cleanup();
  });

  it("extracts stranger identity and unwrapped bio links", () => {
    const { cleanup, doc } = createTestDoc(STRANGER_HTML, "/people/BloodzBoi/");
    const profile = extractPeopleProfile(doc);

    expect(profile?.identity).toMatchObject({
      avatar: "https://img9.doubanio.com/icon/ul54654285-86.webp",
      doumailHref: "https://www.douban.com/doumail/write?to=54654285",
      followersCount: 7554,
      followingCount: 13,
      id: "54654285",
      ipLocation: "北京",
      isFollowing: false,
      joinDate: "2011-09-26",
      location: "北京",
      locationHref: "https://beijing.douban.com/",
      name: "血男孩",
      perspective: "stranger",
      signature: "full time digger",
      slug: "BloodzBoi",
    });

    const bioLinks = profile?.identity.bioParagraphs
      .flat()
      .filter((part) => part.type === "link");
    expect(bioLinks).toStrictEqual([
      {
        href: "https://boxd.it/cllKb",
        text: "https://boxd.it/cllKb",
        type: "link",
      },
    ]);
    expect(profile?.identity.bioText).toContain("你好，我叫血男孩");
    expect(profile?.identity.bioText).toContain("bad-link");

    cleanup();
  });

  it("extracts common tastes and article media shelves with series detection and default covers", () => {
    const { cleanup, doc } = createTestDoc(STRANGER_HTML, "/people/BloodzBoi/");
    const profile = extractPeopleProfile(doc);

    expect({
      commonCount: profile?.common?.totalCount,
      firstCommon: profile?.common?.items[0]?.title,
      shelfKinds: profile?.shelves.map((shelf) => shelf.kind),
    }).toStrictEqual({
      commonCount: 39,
      firstCommon: "爱尔兰人",
      shelfKinds: ["movie", "book", "music", "game"],
    });

    const movieShelf = profile?.shelves.find((s) => s.kind === "movie");
    expect({
      column: movieShelf?.column,
      doulistCount: movieShelf?.doulistCount,
      firstItem: movieShelf?.states[0]?.items[0],
      hasCovers: movieShelf?.hasCovers,
      secondItem: movieShelf?.states[0]?.items[1],
    }).toMatchObject({
      column: "article",
      doulistCount: 3,
      firstItem: {
        isDefaultCover: true,
        mediaForm: "movie",
        title: "Behind the Green Ring",
      },
      hasCovers: true,
      secondItem: {
        isDefaultCover: false,
        mediaForm: "series",
        title: "无耻之徒(美版) 第一季",
      },
    });

    cleanup();
  });

  it("extracts aside media shelves as text-only shelves without covers", () => {
    const { cleanup, doc } = createTestDoc(STRANGER_HTML, "/people/BloodzBoi/");
    const profile = extractPeopleProfile(doc);

    const bookShelf = profile?.shelves.find((s) => s.kind === "book");
    const gameShelf = profile?.shelves.find((s) => s.kind === "game");
    expect(
      bookShelf?.states.map(({ key, items }) => [
        key,
        items.map(({ title }) => title),
      ])
    ).toStrictEqual([
      ["wish", ["厨室机密", "Get Jiro"]],
      ["collect", ["安吉拉·卡特的精怪故事集"]],
    ]);
    expect(
      gameShelf?.states.map(({ key, count, items }) => [
        key,
        count,
        items.map(({ title }) => title),
      ])
    ).toStrictEqual([
      ["do", 1, ["足球经理2023"]],
      ["wish", 13, ["不朽"]],
      ["collect", 273, []],
    ]);

    expect({
      bookColumn: bookShelf?.column,
      bookCountGroups: bookShelf?.counts.length,
      bookHasCovers: bookShelf?.hasCovers,
      gameColumn: gameShelf?.column,
      gameHasCovers: gameShelf?.hasCovers,
    }).toStrictEqual({
      bookColumn: "aside",
      bookCountGroups: 2,
      bookHasCovers: false,
      gameColumn: "aside",
      gameHasCovers: false,
    });

    cleanup();
  });

  it("maps an in-progress book and a covered game to their native states", () => {
    const { doc, cleanup } = createTestDoc(STRANGER_HTML, "/people/BloodzBoi/");
    const book = doc.querySelector("#book");
    book?.insertAdjacentHTML(
      "beforeend",
      `
      <div class="sub-title">在读</div>
      <ul class="mbt"><li><a href="https://book.douban.com/subject/42/">正在看的书</a></li></ul>
    `
    );
    const game = doc.querySelector("#game");
    game?.replaceChildren();
    game?.insertAdjacentHTML(
      "afterbegin",
      `
      <h2><span class="pl"><a href="games?action=collect">玩过1</a></span></h2>
      <div class="obssin"><div class="substatus">玩过</div><ul><li>
        <a href="https://www.douban.com/game/34844285/"><img alt="俄罗斯钓鱼4" src="https://img3.doubanio.com/lpic/s34321502.jpg"></a>
      </li></ul></div>
    `
    );
    const profile = extractPeopleProfile(doc);
    expect(
      profile?.shelves.find(({ kind }) => kind === "book")?.states
    ).toContainEqual(
      expect.objectContaining({
        key: "do",
        label: "在读",
        items: [expect.objectContaining({ title: "正在看的书" })],
      })
    );
    expect(
      profile?.shelves.find(({ kind }) => kind === "game")?.states
    ).toStrictEqual([
      expect.objectContaining({
        key: "collect",
        label: "玩过",
        count: 1,
        items: [expect.objectContaining({ title: "俄罗斯钓鱼4" })],
      }),
    ]);
    cleanup();
  });

  it("extracts doulists, reviews, notes, statuses, board, and long-tail archives", () => {
    const { cleanup, doc } = createTestDoc(STRANGER_HTML, "/people/BloodzBoi/");
    const profile = extractPeopleProfile(doc);

    expect({
      doulistCounts: profile?.doulists?.items.map((item) => item.count),
      doulistsCreated: profile?.doulists?.createdCount,
      doulistsFollowed: profile?.doulists?.followedCount,
    }).toStrictEqual({
      doulistCounts: [12, 5],
      doulistsCreated: 12,
      doulistsFollowed: 2,
    });

    expect({
      note: profile?.notes?.items[0],
      review: profile?.reviews?.items[0],
      reviewTotal: profile?.reviews?.totalCount,
    }).toMatchObject({
      note: {
        date: "2025-10-02 23:36:59",
        replyCount: 7,
        title: "前几天去了釜山电影节",
      },
      review: {
        id: "17863070",
        replyCount: 27,
        reviewUrl: "https://movie.douban.com/review/17863070/",
        stars: 4,
        subjectTitle: "泥面人",
        title: "首映，@CGV Yongsan I-Park Mall 首尔",
      },
      reviewTotal: 48,
    });

    expect({
      archives: profile?.archives.map((group) => group.kind),
      boardCanPost: profile?.board?.canPost,
      firstBoardItem: profile?.board?.items[0],
      firstStatus: profile?.statuses?.items[0],
    }).toMatchObject({
      archives: ["podcasts", "apps", "event", "minisite"],
      boardCanPost: false,
      firstBoardItem: {
        author: "ucmg",
        cid: "44052041",
      },
      firstStatus: {
        canDelete: false,
        likes: 1,
        quote: "这张混音选曲太狠了",
        sid: "10161181076",
        stars: 4,
        time: "今天凌晨",
      },
    });

    cleanup();
  });

  it("extracts self perspective, strips signature placeholder and bio edit link, and filters empty sections", () => {
    const { cleanup, doc } = createTestDoc(SELF_HTML, "/people/184621143/");
    const profile = extractPeopleProfile(doc);

    expect(profile?.identity).toMatchObject({
      avatar: null,
      bioText: "狠话太逼真",
      ck: "1LbU",
      followersCount: 3,
      followingCount: 3,
      id: "184621143",
      ipLocation: "广东",
      joinDate: "2018-09-16",
      name: "窑山村霸",
      perspective: "self",
      settingsHref: "https://www.douban.com/settings/",
      signature: null,
      slug: null,
    });
    expect(profile?.identity.bioText).not.toContain("编辑");
    expect(profile?.identity.createEntries.length).toBeGreaterThanOrEqual(2);
    expect({
      archives: profile?.archives.map((group) => group.kind),
      boardCanPost: profile?.board?.canPost,
      common: profile?.common,
      notes: profile?.notes,
      reviews: profile?.reviews,
      statusCanDelete: profile?.statuses?.items[0]?.canDelete,
    }).toStrictEqual({
      archives: ["group"],
      boardCanPost: true,
      common: null,
      notes: null,
      reviews: null,
      statusCanDelete: true,
    });

    cleanup();
  });

  it("rejects unsafe schemes, validates .douban.com hostnames, strips 添加自我介绍, handles <br/> boundaries, and strips regex-meta board authors", () => {
    const html = `
      <div id="wrapper">
        <div id="db-usr-profile">
          <div class="info">
            <h1>测试用户</h1>
            <ul><li><a href="${UNSAFE_JS_URL}/settings/">设置</a></li></ul>
          </div>
        </div>
        <div id="profile">
          <img class="userface" src="${UNSAFE_JS_URL}" />
          <div class="user-info">
            常居:<a href="https://evil.example/?q=.douban.com">假北京</a>
            <div class="pl">184621143<br/>2018-09-16加入<br/>IP属地：广东<br/>其他</div>
          </div>
          <div class="user-intro">
            <span id="intro_display">( <a href="#">添加自我介绍</a> )</span>
          </div>
          <div class="user-opt">
            <a href="${UNSAFE_JS_URL}/doumail/write?to=184621143">发豆邮</a>
          </div>
        </div>
        <div id="common" class="mod">
          <h2>共同的喜好(2)</h2>
          <ul>
            <li><a href="${UNSAFE_JS_URL}/subject/1/" title="坏链接"><img src="https://img9.doubanio.com/a.webp" /></a></li>
            <li><a href="https://movie.douban.com/subject/2/" title="坏图"><img src="${UNSAFE_JS_URL}" /></a></li>
          </ul>
        </div>
        <div id="movie" class="mod">
          <h2>我看 (<span class="pl"><a href="${UNSAFE_JS_URL}">1部看过</a> · <a href="/people/custom/subject_doulists/movie">2个片单</a></span>)</h2>
          <div class="substatus">看过</div>
          <ul>
            <li class="aob"><a href="${UNSAFE_JS_URL}/subject/3/" title="坏电影"><img src="https://img9.doubanio.com/b.webp" /></a></li>
            <li class="aob"><a href="https://movie.douban.com/subject/4/" title="好电影"><img src="${UNSAFE_JS_URL}" /></a></li>
          </ul>
        </div>
        <div id="doulist" class="mod">
          <h2>豆列 (<span class="pl"><a href="${UNSAFE_JS_URL}">创建1</a></span>)</h2>
          <ul>
            <li><a href="${UNSAFE_JS_URL}/doulist/1/">坏豆列 (1)</a></li>
            <li><a href="/doulist/2/">好豆列 (2)</a></li>
          </ul>
        </div>
        <div id="review" class="mod">
          <h2>评论 (<span class="pl"><a href="${UNSAFE_JS_URL}/reviews">评论1</a></span>)</h2>
          <ul class="tlst">
            <li class="nlst"><h3><a href="${UNSAFE_JS_URL}/review/1/">坏影评</a></h3></li>
          </ul>
          <ul class="tlst">
            <li class="nlst"><h3><a href="https://movie.douban.com/review/2/">好影评</a></h3></li>
            <li class="ilst"><a href="${UNSAFE_JS_URL}/subject/9/" title="坏条目"><img src="${UNSAFE_JS_URL}" /></a></li>
          </ul>
        </div>
        <div id="note" class="mod">
          <h2>日记 (<span class="pl"><a href="${UNSAFE_JS_URL}/notes">全部</a></span>)</h2>
          <div class="note-item"><h3><a href="${UNSAFE_JS_URL}/note/1/">坏日记</a></h3></div>
        </div>
        <div id="statuses" class="mod">
          <h2>广播 (<span class="pl"><a href="${UNSAFE_JS_URL}/statuses">全部</a></span>)</h2>
          <div class="status-item" data-sid="99">
            <div class="text"><a href="${UNSAFE_JS_URL}/subject/1/">目标</a></div>
            <div class="actions"><span class="created_at"><a href="${UNSAFE_JS_URL}/status/99/">刚刚</a></span></div>
          </div>
        </div>
        <div id="board" class="mod">
          <h2>留言板 (<span class="pl"><a href="${UNSAFE_JS_URL}/board">全部</a></span>)</h2>
          <ul id="comments">
            <li class="comment-item" data-cid="7">
              <div class="pic"><a href="${UNSAFE_JS_URL}"><img src="${UNSAFE_JS_URL}" /></a></div>
              <div class="content"><a href="${UNSAFE_JS_URL}">[user].*</a>：内容正文</div>
            </li>
          </ul>
        </div>
        <div id="friend" class="mod">
          <h2>关注 (<span class="pl"><a href="${UNSAFE_JS_URL}/contacts">成员1</a></span>)</h2>
          <dl class="obu">
            <dt><img src="${UNSAFE_JS_URL}" /></dt>
            <dd><a href="${UNSAFE_JS_URL}/people/9/">坏友邻</a></dd>
          </dl>
        </div>
        <div id="group" class="mod">
          <h2>小组 (<span class="pl"><a href="${UNSAFE_JS_URL}/groups">全部</a></span>)</h2>
          <ul><li><a href="${UNSAFE_JS_URL}/group/1/">坏小组</a></li></ul>
        </div>
      </div>
    `;
    const { cleanup, doc } = createTestDoc(html, "/people/custom-slug/");
    const profile = extractPeopleProfile(doc);

    expect({
      archives: profile?.archives,
      boardItem: profile?.board?.items[0],
      commonItems: profile?.common?.items,
      doulists: profile?.doulists,
      friends: profile?.friends,
      identity: profile?.identity,
      notes: profile?.notes,
      reviews: profile?.reviews,
      shelf: profile?.shelves[0],
      statuses: profile?.statuses,
    }).toMatchObject({
      archives: [],
      boardItem: {
        author: "[user].*",
        authorHref: null,
        avatar: null,
        cid: "7",
        text: "内容正文",
      },
      commonItems: [
        {
          cover: null,
          href: "https://movie.douban.com/subject/2/",
          isDefaultCover: false,
          kind: "movie",
          mediaForm: "movie",
          subtitle: null,
          title: "坏图",
        },
      ],
      doulists: {
        createdCount: null,
        createdHref: null,
        items: [
          {
            count: 2,
            href: new URL("/doulist/2/", doc.baseURI).href,
            id: "2",
            title: "好豆列",
          },
        ],
      },
      friends: {
        followingCount: 1,
        followingHref: null,
        items: [],
        siteCount: null,
        siteHref: null,
      },
      identity: {
        avatar: null,
        bioParagraphs: [],
        bioText: "",
        doumailHref: null,
        id: "184621143",
        ipLocation: "广东",
        joinDate: "2018-09-16",
        location: "假北京",
        locationHref: null,
        settingsHref: null,
        slug: "custom-slug",
      },
      notes: null,
      reviews: {
        allHref: null,
        items: [
          {
            id: "2",
            poster: null,
            subjectHref: null,
            title: "好影评",
          },
        ],
      },
      shelf: {
        counts: [],
        doulistCount: 2,
        doulistHref: new URL(
          "/people/custom/subject_doulists/movie",
          doc.baseURI
        ).href,
        states: [
          {
            items: [
              {
                cover: null,
                href: "https://movie.douban.com/subject/4/",
                title: "好电影",
              },
            ],
          },
        ],
      },
      statuses: {
        allHref: null,
        items: [{ href: null, sid: "99", targetHref: null }],
      },
    });

    cleanup();
  });

  it("falls back to img alt or anchor text when title attribute is empty or whitespace", () => {
    const html = `
      <div id="wrapper">
        <div id="db-usr-profile"><div class="info"><h1>测试用户</h1></div></div>
        <div id="profile"><div class="user-info"><div class="pl">1001</div></div></div>
        <div id="common" class="mod">
          <h2>共同的喜好(2)</h2>
          <ul>
            <li><a href="https://movie.douban.com/subject/10/" title=""><img alt="来自alt的片名" src="https://img9.doubanio.com/a.webp" /></a></li>
            <li><a href="https://movie.douban.com/subject/11/" title="   ">来自文本的片名</a></li>
          </ul>
        </div>
      </div>
    `;
    const { cleanup, doc } = createTestDoc(html, "/people/1001/");
    const profile = extractPeopleProfile(doc);

    expect(profile?.common?.items.map((item) => item.title)).toStrictEqual([
      "来自alt的片名",
      "来自文本的片名",
    ]);

    cleanup();
  });

  it("keeps stranger perspective and common section when Douban renders hidden edit_intro without self controls", () => {
    const html = `
      <div id="wrapper">
        <div id="db-usr-profile">
          <div class="info"><h1>血男孩</h1></div>
        </div>
        <div id="profile">
          <div class="user-info"><div class="pl">54654285(BloodzBoi)</div></div>
          <div id="edit_intro" class="j edtext pl">
            <span id="intro_display">你好，我叫血男孩</span>
            <form style="display: none;" action="/j/people/BloodzBoi/edit_intro" name="edit_intro">
              <textarea name="intro">你好，我叫血男孩</textarea>
            </form>
          </div>
          <div class="user-opt">
            <a href="#" id="54654285" class="a-btn-add mr10 add_contact">关注此人</a>
            <a class="a-btn mr5" href="https://www.douban.com/doumail/write?to=54654285">发豆邮</a>
          </div>
        </div>
        <div id="common">
          <h2>我和血男孩共同的喜好(39)</h2>
          <div id="common_54654285_">
            <ul id="win">
              <li class="aob"><a href="https://movie.douban.com/subject/6981153/" title="爱尔兰人"><img src="https://img9.doubanio.com/p1.webp" /></a></li>
            </ul>
          </div>
        </div>
      </div>
    `;
    const { cleanup, doc } = createTestDoc(html, "/people/54654285/");
    const profile = extractPeopleProfile(doc);

    expect({
      bioEditAction: profile?.identity.bioEditAction,
      commonUid: profile?.common?.uid,
      perspective: profile?.identity.perspective,
    }).toStrictEqual({
      bioEditAction: null,
      commonUid: "54654285",
      perspective: "stranger",
    });

    cleanup();
  });

  it("strips #remarkMod from heading name and extracts followGroups, unbanHref, and reportHref", () => {
    const html = `
      <div id="wrapper">
        <div id="db-usr-profile">
          <div class="info">
            <h1>
              血男孩
              <div id="remarkMod">
                <a id="editRemark" href="#">添加备注</a>
              </div>
              <div class="signature_display pl">full time digger</div>
            </h1>
          </div>
        </div>
        <div id="profile">
          <div class="user-info"><div class="pl">54654285 (BloodzBoi)</div></div>
          <div class="user-opt">
            <span class="a_remove_contact">已关注</span>
            <div class="set-group-list">
              <ul>
                <li><label><input type="checkbox" value="101" checked /> 影迷好友</label></li>
                <li><label><input type="checkbox" value="102" /> 同城豆友</label></li>
                <li class="last"><input type="checkbox" value="999" /> 忽略项</li>
                <li class="create-new"><a href="#">创建新分组</a></li>
              </ul>
            </div>
            <a class="a_unban" href="/contacts/blacklist?remove=54654285">移出黑名单</a>
            <a href="https://www.douban.com/doumail/write?to=54654285">发豆邮</a>
          </div>
        </div>
      </div>
    `;
    const { cleanup, doc } = createTestDoc(html, "/people/BloodzBoi/");
    const profile = extractPeopleProfile(doc);

    expect(profile?.identity).toMatchObject({
      followGroups: [
        { checked: true, id: "101", name: "影迷好友" },
        { checked: false, id: "102", name: "同城豆友" },
      ],
      isBlocked: true,
      isFollowing: true,
      name: "血男孩",
      reportHref:
        "https://www.douban.com/misc/audit_report?url=https%3A%2F%2Fwww.douban.com%2Fpeople%2FBloodzBoi%2F&type=account",
      signature: "full time digger",
      unbanHref: new URL("/contacts/blacklist?remove=54654285", doc.baseURI)
        .href,
    });

    cleanup();
  });

  it("provides all 3 canonical safe quick-create entries on self even when native modules are absent", () => {
    const html = `
      <div id="wrapper">
        <div id="db-usr-profile">
          <div class="info">
            <h1>窑山村霸</h1>
            <ul><li><a href="https://www.douban.com/settings/">设置</a></li></ul>
          </div>
        </div>
        <div id="profile">
          <div class="user-info"><div class="pl">184621143</div></div>
        </div>
      </div>
    `;
    const { cleanup, doc } = createTestDoc(html, "/people/184621143/");
    const profile = extractPeopleProfile(doc);

    expect(profile?.identity.createEntries).toStrictEqual([
      { href: "https://www.douban.com/note/create", label: "写日记" },
      {
        href: "https://www.douban.com/photos/album/add",
        label: "发照片 / 相册",
      },
      { href: "https://www.douban.com/doulist/new", label: "创建豆列" },
    ]);

    cleanup();
  });

  it("buildBioLinesFromText linkifies safe http(s) URLs across lines and keeps unsafe schemes as plain text", () => {
    const lines = buildBioLinesFromText(
      `你好，我叫血男孩\nLetterboxd · https://boxd.it/cllKb\nBad · ${UNSAFE_JS_URL}`
    );

    expect(lines).toStrictEqual([
      [{ text: "你好，我叫血男孩", type: "text" }],
      [
        { text: "Letterboxd · ", type: "text" },
        {
          href: "https://boxd.it/cllKb",
          text: "https://boxd.it/cllKb",
          type: "link",
        },
      ],
      [{ text: `Bad · ${UNSAFE_JS_URL}`, type: "text" }],
    ]);
  });

  it("trims trailing sentence punctuation and unmatched closing parens from bio URLs while keeping balanced parens", () => {
    const lines = buildBioLinesFromText(
      "访问 https://boxd.it/cllKb.\n括号 (https://boxd.it/cllKb)\n维基 (https://en.wikipedia.org/wiki/Foo_(bar))."
    );

    expect(lines).toStrictEqual([
      [
        { text: "访问 ", type: "text" },
        {
          href: "https://boxd.it/cllKb",
          text: "https://boxd.it/cllKb",
          type: "link",
        },
        { text: ".", type: "text" },
      ],
      [
        { text: "括号 (", type: "text" },
        {
          href: "https://boxd.it/cllKb",
          text: "https://boxd.it/cllKb",
          type: "link",
        },
        { text: ")", type: "text" },
      ],
      [
        { text: "维基 (", type: "text" },
        {
          href: "https://en.wikipedia.org/wiki/Foo_(bar)",
          text: "https://en.wikipedia.org/wiki/Foo_(bar)",
          type: "link",
        },
        { text: ").", type: "text" },
      ],
    ]);
  });

  it("linkifies URLs in textarea bio fallback and strips fragment-only self edit anchors", () => {
    const html = `
      <div id="wrapper">
        <div id="db-usr-profile">
          <div class="info">
            <h1>测试用户</h1>
            <ul><li><a href="https://www.douban.com/settings/">设置</a></li></ul>
          </div>
        </div>
        <div id="profile">
          <div class="user-info"><div class="pl">184621143</div></div>
          <div class="user-intro">
            <span id="intro_display">狠话太逼真 ( <a href="#edit">编辑</a> )</span>
          </div>
        </div>
      </div>
    `;
    const fragmentEdit = createTestDoc(html, "/people/184621143/");
    const fragmentProfile = extractPeopleProfile(fragmentEdit.doc);
    expect(fragmentProfile?.identity.bioText).toBe("狠话太逼真");
    fragmentEdit.cleanup();

    const textareaHtml = `
      <div id="wrapper">
        <div id="db-usr-profile">
          <div class="info">
            <h1>测试用户</h1>
            <ul><li><a href="https://www.douban.com/settings/">设置</a></li></ul>
          </div>
        </div>
        <div id="profile">
          <div class="user-info"><div class="pl">184621143</div></div>
          <div class="user-intro">
            <span id="intro_display"></span>
            <form action="/j/people/184621143/edit_intro">
              <textarea name="intro">看片记录 (https://boxd.it/cllKb).</textarea>
            </form>
          </div>
        </div>
      </div>
    `;
    const textareaDoc = createTestDoc(textareaHtml, "/people/184621143/");
    const textareaProfile = extractPeopleProfile(textareaDoc.doc);
    expect(textareaProfile?.identity.bioParagraphs).toStrictEqual([
      [
        { text: "看片记录 (", type: "text" },
        {
          href: "https://boxd.it/cllKb",
          text: "https://boxd.it/cllKb",
          type: "link",
        },
        { text: ").", type: "text" },
      ],
    ]);
    textareaDoc.cleanup();
  });

  it("extracts live Douban .doulist-left-list-item previews, .pl2.clst truncated review titles, and ul.mbt > li.mbtr2 notes", () => {
    const html = `
      <div id="wrapper">
        <div id="db-usr-profile">
          <div class="info"><h1>血男孩</h1></div>
        </div>
        <div id="profile">
          <div class="user-info"><div class="pl">54654285</div></div>
        </div>
        <div id="doulist">
          <h2>血男孩的豆列 (<span class="pl"><a href="https://www.douban.com/people/BloodzBoi/doulists/">创建12</a> · <a href="https://www.douban.com/people/BloodzBoi/doulists/collect">关注2</a></span>)</h2>
          <div class="doulist-list doulist-left-list">
            <div class="doulist-line">
              <div class="doulist-list doulist-left-list-item">
                <a href="https://www.douban.com/doulist/164939317/">釜山国际电影节2026 - 我要...</a>
                <div class="desc">
                  共12部
                  <span class="update-time">2026-09-23更新</span>
                  <div class="doulist-details">
                    <p>1.林中绿洲 Oase</p>
                    <p>2.夏日红炎 Les Roches Rouges</p>
                    <p>3.爱未知 M</p>
                    <p>...</p>
                  </div>
                </div>
              </div>
              <div class="doulist-list doulist-left-list-item">
                <a href="https://www.douban.com/doulist/163435569/">血男孩的二零二六年度最佳</a>
                <div class="desc">
                  共5张
                  <span class="update-time">2026-02-25更新</span>
                </div>
              </div>
            </div>
          </div>
        </div>
        <div id="review">
          <h2>血男孩的评论 (<span class="pl"><a href="https://www.douban.com/people/BloodzBoi/reviews">评论48</a></span>)</h2>
          <ul class="tlst">
            <li class="pl2 clst">
              <a title="完整的书评标题很长被截断" href="https://book.douban.com/review/22334455/">完整的书评标...</a>
            </li>
            <li class="ilst">
              <a href="https://book.douban.com/subject/1082586/" title="厨室机密"><img src="https://img3.doubanio.com/view/subject/m/public/s123.jpg" alt="厨室机密" /></a>
            </li>
            <li class="clst report-comment">
              <span class="starb"><a href="https://www.douban.com/people/BloodzBoi/">血男孩</a> 评论: <a href="https://book.douban.com/subject/1082586/">Kitchen Confidential</a></span>
              <span class="allstar50"></span>
              <div class="review-short">读完第一遍就想重读</div>
            </li>
          </ul>
        </div>
        <div id="note">
          <h2>血男孩的日记 (<span class="pl"><a href="https://www.douban.com/people/BloodzBoi/notes">全部</a></span>)</h2>
          <div class="content">
            <ul class="mbt">
              <li class="mbtr2">
                <div class="note-header pl2">
                  <a title="前几天去了釜山电影节完整标题" href="https://www.douban.com/note/876325659/" class="ll">前几天去了釜山...</a>
                  <br /><div><span class="pl">2025-10-02 23:36:59</span></div>
                </div>
                <div class="note" id="note_876325659_short">
                  <div class="note-abstract">今年的釜山电影节是我第一次孤身一人出国去看电影...</div>
                  <a href="https://www.douban.com/note/876325659/#comments">(7回应)</a>
                </div>
              </li>
            </ul>
          </div>
        </div>
      </div>
    `;
    const { cleanup, doc } = createTestDoc(html, "/people/BloodzBoi/");
    const profile = extractPeopleProfile(doc);

    expect(profile?.doulists?.items).toStrictEqual([
      {
        count: 12,
        countUnit: "部",
        href: "https://www.douban.com/doulist/164939317/",
        id: "164939317",
        preview: [
          "1.林中绿洲 Oase",
          "2.夏日红炎 Les Roches Rouges",
          "3.爱未知 M",
        ],
        title: "釜山国际电影节2026 - 我要...",
        updatedAt: "2026-09-23更新",
      },
      {
        count: 5,
        countUnit: "张",
        href: "https://www.douban.com/doulist/163435569/",
        id: "163435569",
        preview: [],
        title: "血男孩的二零二六年度最佳",
        updatedAt: "2026-02-25更新",
      },
    ]);
    expect(profile?.reviews?.items[0]).toMatchObject({
      id: "22334455",
      replyCount: null,
      reviewUrl: "https://book.douban.com/review/22334455/",
      stars: 5,
      subjectHref: "https://book.douban.com/subject/1082586/",
      subjectTitle: "厨室机密",
      title: "完整的书评标题很长被截断",
    });
    expect(profile?.notes?.items[0]).toStrictEqual({
      date: "2025-10-02 23:36:59",
      excerpt: "今年的釜山电影节是我第一次孤身一人出国去看电影...",
      href: "https://www.douban.com/note/876325659/",
      id: "876325659",
      replyCount: 7,
      title: "前几天去了釜山电影节完整标题",
    });

    cleanup();
  });

  it("extracts live Douban status text, single-digit stars, sibling like counts, mbtl/mbtrdot board items, verify-avatar friends, and group counts", () => {
    const html = `
      <div id="db-usr-profile">
        <div class="pic"><a href="https://www.douban.com/people/54654285/"><img src="https://img9.doubanio.com/icon/u54654285-86.jpg" alt="血男孩" /></a></div>
        <div class="info"><h1>血男孩</h1></div>
      </div>
      <div id="profile"><div class="user-info"><div class="pl">54654285</div></div></div>
      <div id="content">
        <div class="aside">
          <div id="statuses">
            <h2>我的广播 <span class="pl">(<a href="https://www.douban.com/people/54654285/statuses">全部</a>)</span></h2>
            <div class="status-item" data-sid="5678901234">
              <div class="mod">
                <div class="bd">
                  <div class="text">
                    <a href="https://www.douban.com/people/54654285/">血男孩</a> 听过
                    <a href="https://music.douban.com/subject/100200/">某张专</a>
                    <span class="allstar4"></span>
                  </div>
                  <p class="status-content"><span class="status-text">今晚循环十遍</span></p>
                  <div class="actions">
                    <span class="created_at"><a href="https://douc.cc/shortUrl">2小时前</a></span>
                    <a class="btn btn-action-reply" data-action-type="reply" href="https://www.douban.com/people/54654285/status/5678901234/">回应 (3)</a>
                    <a class="btn btn-like" data-action-type="like" href="https://www.douban.com/people/54654285/status/5678901234/">赞</a>
                    <span class="count like-count" data-count="12">(12)</span>
                    <a class="btn btn-reshare" data-action-type="reshare" href="javascript:void(0)">转发</a>
                  </div>
                </div>
              </div>
            </div>
            <div class="status-item" data-sid="987654321">
              <div class="bd">
                <div class="text"><a href="https://www.douban.com/people/184621143/">窑山村霸</a> 说:</div>
                <div class="status-saying"><blockquote><p>自己发的广播</p></blockquote></div>
                <div class="actions">
                  <span class="created_at"><a href="https://www.douban.com/people/184621143/status/987654321/">昨天</a></span>
                  <a class="btn btn-action-reply-delete" data-action-type="deleteStatus" href="javascript:void(0)">删除</a>
                </div>
              </div>
            </div>
          </div>
          <div id="board">
            <h2>留言板 <span class="pl">(<a href="https://www.douban.com/people/54654285/board">全部</a>)</span></h2>
            <form name="bpform" method="post">
              <textarea name="bp_text"></textarea>
            </form>
            <ul class="mbt" id="comments">
              <li class="mbtl">
                <a href="https://www.douban.com/people/ucmg/">
                  <img src="https://img3.doubanio.com/icon/u12345-1.jpg" alt="ucmg" />
                </a>
              </li>
              <li class="mbtrdot comment-item" data-cid="44052041">
                <a href="https://www.douban.com/people/ucmg/">ucmg</a>
                <span class="pl">2025-11-12 08:25</span>
                <div class="gact post-action content"><div class="comment-report"><a rel="nofollow" href="javascript:void(0)">投诉</a></div></div>
                真正想看的留言内容
                <div class="delete"><a href="https://www.douban.com/people/54654285/?del_comment=44052041&ck=ab12">删除</a></div>
              </li>
            </ul>
          </div>
          <div id="friend">
            <h2>关注 <span class="pl">(<a href="https://www.douban.com/people/54654285/contacts">10</a>)</span></h2>
            <dl class="obu">
              <dt>
                <a href="https://www.douban.com/people/139444387/">
                  <div class="verify-avatar" style="background-image: url(https://img3.doubanio.com/f/shire/verify.png), url(https://img3.doubanio.com/icon/up139444387-12.jpg)"></div>
                </a>
              </dt>
              <dd><a href="https://www.douban.com/people/139444387/">深焦DeepFocus</a></dd>
            </dl>
          </div>
          <div id="group">
            <h2>小组 <span class="pl">(<a href="https://www.douban.com/people/54654285/groups">1</a>)</span></h2>
            <dl class="ob">
              <dt><a href="https://www.douban.com/group/12345/"><img src="https://img3.doubanio.com/view/group/1.jpg" /></a></dt>
              <dd><a href="https://www.douban.com/group/12345/">韩剧</a> <span>(468506)</span></dd>
            </dl>
          </div>
        </div>
      </div>
    `;
    const { cleanup, doc } = createTestDoc(html, "/people/54654285/");
    const profile = extractPeopleProfile(doc);

    expect(profile?.statuses?.items).toStrictEqual([
      {
        actionPrefix: "听过",
        canDelete: false,
        canLike: true,
        canReshare: true,
        headline: "血男孩 听过 某张专",
        href: "https://www.douban.com/people/54654285/status/5678901234/",
        liked: false,
        likes: 12,
        quote: "今晚循环十遍",
        replyCount: 3,
        sid: "5678901234",
        stars: 4,
        targetHref: "https://music.douban.com/subject/100200/",
        targetTitle: "某张专",
        time: "2小时前",
      },
      {
        actionPrefix: "说",
        canDelete: true,
        canLike: false,
        canReshare: false,
        headline: "窑山村霸 说:",
        href: "https://www.douban.com/people/184621143/status/987654321/",
        liked: false,
        likes: 0,
        quote: "自己发的广播",
        replyCount: null,
        sid: "987654321",
        stars: null,
        targetHref: null,
        targetTitle: null,
        time: "昨天",
      },
    ]);

    expect(profile?.board).toStrictEqual({
      allHref: "https://www.douban.com/people/54654285/board",
      canPost: true,
      items: [
        {
          author: "ucmg",
          authorHref: "https://www.douban.com/people/ucmg/",
          avatar: "https://img3.doubanio.com/icon/u12345-1.jpg",
          canDelete: true,
          cid: "44052041",
          deleteHref:
            "https://www.douban.com/people/54654285/?del_comment=44052041&ck=ab12",
          text: "真正想看的留言内容",
          time: "2025-11-12 08:25",
        },
      ],
      postAction: "https://www.douban.com/people/54654285/",
    });

    expect(profile?.friends?.items[0]).toStrictEqual({
      avatar: "https://img3.doubanio.com/icon/up139444387-12.jpg",
      href: "https://www.douban.com/people/139444387/",
      name: "深焦DeepFocus",
    });

    expect(profile?.archives).toStrictEqual([
      {
        allHref: "https://www.douban.com/people/54654285/groups",
        countText: "1",
        items: [
          {
            href: "https://www.douban.com/group/12345/",
            img: "https://img3.doubanio.com/view/group/1.jpg",
            meta: "(468506)",
            title: "韩剧",
          },
        ],
        kind: "group",
        title: "小组",
      },
    ]);

    cleanup();
  });
});
