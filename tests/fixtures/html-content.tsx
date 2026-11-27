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
  <svg><circle /></svg><style>.unused { color: red; }</style>
`;

const root = document.querySelector("main");
if (root) {
  render(<HtmlContent html={html} />, root);
}
