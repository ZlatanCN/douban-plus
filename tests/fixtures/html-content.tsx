import { render } from "preact";

import { HtmlContent } from "../../src/shared/components/common/html-content";

const html = `
  <p style="color:red" id="external-id" data-note="draft" class="atv-douban-root image-caption">正文 <blink>保留文字</blink></p>
  <a href="#section" target="_blank">锚点</a>
  <a href="/review/12/">影评</a>
  <a href="https://example.test/review">其他网站</a>
  <a href="data:text/plain,blocked">禁止的地址</a>
  <img src="//img1.doubanio.com/fixture.jpg" alt="剧照" width="60" />
  <img src="https://example.test/external.png" alt="外部图片" />
  <table><tr><td colspan="2" href="/no">表格</td></tr></table>
  <div class="video-wrapper">
    <div class="video-player-iframe">
      <iframe
        allow="camera; fullscreen"
        frameborder="0"
        onload="alert(1)"
        sandbox="allow-top-navigation"
        src="https://www.bilibili.com/blackboard/html5mobileplayer.html?bvid=BV1zf4y1b7U8&autoplay=1&unused=drop"
      ><script>alert(1)</script>fallback</iframe>
      <div class="video-title">测试视频</div>
    </div>
  </div>
  <iframe src="//player.bilibili.com/player.html?aid=123456&p=2"></iframe>
  <iframe src="https://example.test/embed">blocked</iframe>
  <iframe src="https://www.bilibili.com/video/BV1zf4y1b7U8">blocked</iframe>
  <iframe src="https://www.bilibili.com/blackboard/html5mobileplayer.html">blocked</iframe>
  <iframe srcdoc="<p>blocked</p>"></iframe>
  <svg><circle /></svg><style>.unused { color: red; }</style>
`;

const root = document.querySelector("main");
if (root) {
  render(<HtmlContent html={html} />, root);
}
