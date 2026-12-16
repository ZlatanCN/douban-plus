import { afterEach, describe, expect, it, vi } from "vitest";

import { mountPeople } from "@/modules/people/runtime/mount";

import { createTestDoc } from "../../helpers/doc";

const VALID_PEOPLE_HTML = `
  <div id="wrapper">
    <div id="db-usr-profile">
      <div class="info"><h1>血男孩</h1></div>
    </div>
    <div id="profile">
      <img class="userface" src="https://img9.doubanio.com/icon/ul54654285-86.webp" />
      <div class="user-info"><div class="pl">54654285 (BloodzBoi)<br/>2011-09-26加入</div></div>
    </div>
  </div>
`;

describe(mountPeople, () => {
  afterEach(() => {
    vi.restoreAllMocks();
    document.body.innerHTML = "";
  });

  it("mounts the enhanced root once and sets document title when extraction succeeds", () => {
    const { cleanup, doc } = createTestDoc(
      VALID_PEOPLE_HTML,
      "/people/BloodzBoi/"
    );

    mountPeople(doc);
    mountPeople(doc);

    expect(doc.body.classList.contains("atv-enhanced")).toBeTruthy();
    expect(doc.querySelectorAll("#atv-douban-root")).toHaveLength(1);
    expect(
      doc.querySelector("#atv-douban-root .atv-people-hero")
    ).not.toBeNull();
    expect(doc.querySelector(".atv-stickynav")).not.toBeNull();
    expect(doc.title).toBe("血男孩");

    cleanup();
  });

  it("preserves the native page untouched when core #db-usr-profile or #profile is missing", () => {
    const { cleanup, doc } = createTestDoc(
      '<div id="wrapper"><div id="content"><h1>用户不存在</h1></div></div>',
      "/people/unknown/"
    );

    mountPeople(doc);

    expect(doc.body.classList.contains("atv-enhanced")).toBeFalsy();
    expect(doc.querySelector("#atv-douban-root")).toBeNull();

    cleanup();
  });
});
