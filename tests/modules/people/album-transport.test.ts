import { afterEach, describe, expect, it, vi } from "vitest";

import {
  AlbumLoginError,
  loadAlbumSession,
  removePhoto,
  saveAlbum,
  searchChannels,
  uploadPhoto,
} from "@/modules/people/album/transport";

const saved = () => {
  const response = new Response("");
  Object.defineProperty(response, "url", {
    value: "https://www.douban.com/photos/album/134/",
  });
  return response;
};

describe("album transport", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  const page = "https://www.douban.com/photos/album/upload";
  const html = `
  <script>var UPLOAD_URL = '/photos/test-upload', UPLOAD_AUTH_TOKEN = 'fixture',
    ALBUM_ID = 0, AUTOSAVE_URL = "/photos/test-draft";</script>
  <form id="uploader-form" method="post" action="./test-save">
    <input name="ck" type="hidden" value="sample">
    <div id="photo-upload"></div>
    <label><input type="radio" name="album" value="12">旅行</label>
    <script class="cache-list" type="text/html"><label for="a">旧照片</label><input id="a" name="album" value="13" type="radio"></script>
    <div id="new_album">
      <input name="album_name"><textarea name="album_intro"></textarea>
      <input type="hidden" name="author_tags"><input type="hidden" name="author_tags_clone">
      <input type="radio" name="order" value="True"><input type="radio" name="privacy" value="F">
      <input type="checkbox" name="reply_limit"><input type="checkbox" name="need_watermark"><input type="checkbox" name="is_original">
    </div>
  </form>
  <script type="text/html" id="pic-slot-edit"><li data-pid="$pid">
    <textarea name="caption-$pid"></textarea><input type="hidden" class="field-photo-tags" name="keywords-$pid">
    <a class="lnk-uploader-delete" data-delete-url="/photos/test-delete/$pid"></a>
  </li></script>`;

  const serve = (content = html) => {
    const request = vi
      .fn<
        (
          url: string,
          init: { method: string; body: URLSearchParams }
        ) => Promise<Response>
      >()
      .mockResolvedValueOnce(new Response(content));
    vi.stubGlobal("fetch", request);
    return request;
  };

  const { signal } = new AbortController();

  it("recognizes a sign-in page before looking for upload settings", async () => {
    serve(
      '<form action="https://accounts.douban.com/passport/login"><input type="password"></form>'
    );
    await expect(loadAlbumSession(signal)).rejects.toBeInstanceOf(
      AlbumLoginError
    );
  });

  it("reads the visible and deferred album pages without executing scripts", async () => {
    const request = serve();
    const session = await loadAlbumSession(signal);
    expect(request).toHaveBeenCalledWith(
      page,
      expect.objectContaining({ signal })
    );
    expect(session.albums).toStrictEqual([
      { id: "12", name: "旅行" },
      { id: "13", name: "旧照片" },
    ]);
    expect(session.declaration).toBe("");
  });

  class UploadRequest extends EventTarget {
    static current: UploadRequest;
    constructor() {
      super();
      UploadRequest.current = this;
    }
    upload = new EventTarget();
    open = vi.fn<(method: string, url: string) => void>();
    send = vi.fn<(body: FormData) => void>();
    abort = vi.fn<() => boolean>(() => this.dispatchEvent(new Event("abort")));
    status = 200;
    responseURL = "";
    responseText = '{"r":0,"id":789}';
  }

  const startUpload = async () => {
    serve();
    const session = await loadAlbumSession(signal);
    vi.stubGlobal("XMLHttpRequest", UploadRequest);
    const file = new File(["abc"], "test.jpg");
    const controller = new AbortController();
    const progress = vi.fn<(percent: number) => void>();
    const result = uploadPhoto(session, file, controller.signal, progress);
    return { xhr: UploadRequest.current, progress, file, controller, result };
  };

  it("posts the native multipart fields and reserves 100% for an accepted photo", async () => {
    const { xhr, progress, file, result } = await startUpload();
    expect(xhr.open).toHaveBeenCalledWith(
      "POST",
      "https://www.douban.com/photos/test-upload"
    );
    const data: FormData = xhr.send.mock.calls[0]?.[0];
    expect(Object.fromEntries(data)).toStrictEqual({
      file,
      category: "photo",
      ck: "sample",
      upload_auth_token: "fixture",
      albumid: "0",
    });
    xhr.upload.dispatchEvent(
      new ProgressEvent("progress", {
        loaded: 3,
        total: 3,
        lengthComputable: true,
      })
    );
    expect(progress).toHaveBeenLastCalledWith(95);
    xhr.dispatchEvent(new Event("load"));
    await expect(result).resolves.toBe("789");
    expect(progress).toHaveBeenLastCalledWith(100);
  });

  it("aborts the in-flight upload and ignores late progress", async () => {
    const { xhr, result, controller, progress } = await startUpload();
    controller.abort();
    xhr.dispatchEvent(new Event("load"));
    await expect(result).rejects.toMatchObject({ name: "AbortError" });
    expect(xhr.abort).toHaveBeenCalledOnce();
    expect(progress).not.toHaveBeenCalled();
  });

  it.each([
    ['{"r":1,"id":4,"msg":"图片太大了"}', "图片太大了"],
    [
      '<form action="https://accounts.douban.com/passport/login"></form>',
      "请登录豆瓣后重试",
    ],
    ["invalid", "豆瓣未确认照片上传成功"],
  ])("rejects an unconfirmed upload %s", async (body, message) => {
    const { xhr, result, progress } = await startUpload();
    xhr.responseText = body;
    xhr.dispatchEvent(new Event("load"));
    await expect(result).rejects.toThrow(message);
    expect(progress).not.toHaveBeenCalled();
  });

  it("deletes only via the supplied template and includes an active upload album", async () => {
    const request = serve(html.replace("ALBUM_ID = 0", "ALBUM_ID = 23"));
    const session = await loadAlbumSession(signal);
    await expect(removePhoto(session, "../42")).rejects.toThrow("照片编号无效");
    request.mockResolvedValueOnce(new Response('{"r":0}'));
    await removePhoto(session, "42");
    expect(request).toHaveBeenCalledTimes(2);
    expect(request.mock.calls[1]?.[0]).toBe(
      "https://www.douban.com/photos/test-delete/42"
    );
    expect(Object.fromEntries(request.mock.calls[1]?.[1].body)).toStrictEqual({
      ck: "sample",
      albumid: "23",
    });
  });

  const input = {
    albumId: "",
    name: "夜景",
    intro: "上海",
    channels: [],
    order: "True",
    privacy: "F",
    replyLimit: "on",
    watermark: true,
    original: false,
    photos: [
      { id: "23", description: "早", tags: ["雨", "街景"] },
      { id: "17", description: "晚", tags: [] },
    ],
  };

  it("saves draft captions and order before submitting native controls in photo order", async () => {
    const request = serve();
    const session = await loadAlbumSession(signal);
    request
      .mockResolvedValueOnce(new Response('{"r":0}'))
      .mockResolvedValueOnce(new Response(""))
      .mockResolvedValueOnce(saved());
    await expect(saveAlbum(session, input)).resolves.toStrictEqual({
      url: "https://www.douban.com/photos/album/134/",
    });
    expect(
      request.mock.calls
        .slice(1)
        .map(([url, init]) => [url, init.method, Object.fromEntries(init.body)])
    ).toStrictEqual([
      [
        "https://www.douban.com/photos/test-draft",
        "POST",
        {
          ck: "sample",
          "caption-23": "早",
          "keywords-23": "雨,街景",
          "caption-17": "晚",
          "keywords-17": "",
        },
      ],
      [
        "https://www.douban.com/photos/test-draft",
        "POST",
        { ck: "sample", order_info: "23|17" },
      ],
      [
        "https://www.douban.com/photos/album/test-save",
        "POST",
        {
          ck: "sample",
          album_name: "夜景",
          album_intro: "上海",
          author_tags: "",
          author_tags_clone: "",
          order: "True",
          privacy: "F",
          reply_limit: "on",
          need_watermark: "on",
          "caption-23": "早",
          "keywords-23": "雨,街景",
          "caption-17": "晚",
          "keywords-17": "",
        },
      ],
    ]);
  });

  it("uses the deferred album radio and omits every new-album field", async () => {
    const request = serve();
    const session = await loadAlbumSession(signal);
    request
      .mockResolvedValueOnce(new Response(""))
      .mockResolvedValueOnce(saved());
    await saveAlbum(session, {
      ...input,
      albumId: "13",
      photos: input.photos.slice(0, 1),
    });
    expect(Object.fromEntries(request.mock.calls[2]?.[1].body)).toStrictEqual({
      ck: "sample",
      album: "13",
      "caption-23": "早",
      "keywords-23": "雨,街景",
    });
  });

  it("will not submit an unavailable album or unconfirmed original declaration", async () => {
    const request = serve();
    const session = await loadAlbumSession(signal);
    await expect(
      saveAlbum(session, { ...input, albumId: "999" })
    ).rejects.toThrow("相册");
    await expect(
      saveAlbum(session, { ...input, original: true })
    ).rejects.toThrow("声明");
    expect(request).toHaveBeenCalledOnce();
  });

  it("loads photo album recommendations and search results, then sends names to both hidden controls", async () => {
    const request = serve();
    const session = await loadAlbumSession(signal);
    request
      .mockResolvedValueOnce(Response.json({ tags: [{ name: "旅行" }] }))
      .mockResolvedValueOnce(Response.json({ tags: [{ name: "山野" }] }));
    const channels = await searchChannels("", signal);
    expect(request.mock.calls[1]?.[1].body.get("target_type")).toBe(
      "photo_album"
    );
    const suggestions = await searchChannels(" 山 ", signal);
    expect(request.mock.calls[2]?.[0]).toContain(
      "global_tag/search?q=%E5%B1%B1&count=40"
    );
    request
      .mockResolvedValueOnce(new Response(""))
      .mockResolvedValueOnce(saved());
    await saveAlbum(session, {
      ...input,
      channels: [...channels, ...suggestions],
      photos: input.photos.slice(0, 1),
    });
    expect(Object.fromEntries(request.mock.calls[4]?.[1].body)).toMatchObject({
      author_tags: "旅行,山野",
      author_tags_clone: "旅行,山野",
    });
  });

  it("rejects channel names containing a delimiter", async () => {
    const request = serve();
    const session = await loadAlbumSession(signal);
    await expect(
      saveAlbum(session, { ...input, channels: [{ id: "a,b", name: "a,b" }] })
    ).rejects.toThrow("频道");
    expect(request).toHaveBeenCalledOnce();
  });

  it("extracts declaration paragraphs from the copyright statement and submits consent only when checked", async () => {
    const request = serve(
      html.replace(
        "</form>",
        '<a class="js-show-statement">《豆瓣原创相册声明》</a></form><div class="copyright-statement"><h5>豆瓣原创相册声明</h5><p>测试条款甲</p><p>测试条款乙</p></div>'
      )
    );
    const session = await loadAlbumSession(signal);
    expect(session.declaration).toBe("测试条款甲\n测试条款乙");
    request
      .mockResolvedValueOnce(new Response(""))
      .mockResolvedValueOnce(saved());
    await saveAlbum(session, {
      ...input,
      original: true,
      photos: input.photos.slice(0, 1),
    });
    expect(request.mock.calls[2]?.[1].body.get("is_original")).toBe("on");
  });

  it("stops before the final POST when the server rejects a draft", async () => {
    const request = serve();
    const session = await loadAlbumSession(signal);
    request.mockResolvedValueOnce(new Response('{"r":1,"msg":"照片不存在"}'));
    await expect(saveAlbum(session, input)).rejects.toThrow("照片不存在");
    expect(request).toHaveBeenCalledTimes(2);
  });

  it("does not publish a private album when its requested visibility is unavailable", async () => {
    const request = serve();
    const session = await loadAlbumSession(signal);
    await expect(
      saveAlbum(session, { ...input, privacy: "X" })
    ).rejects.toThrow("浏览权限");
    expect(request).toHaveBeenCalledOnce();
  });

  it("requires a confirmed result and propagates redirects to login on save", async () => {
    const request = serve();
    const session = await loadAlbumSession(signal);
    const single = { ...input, photos: input.photos.slice(0, 1) };
    const login = new Response("");
    Object.defineProperty(login, "url", {
      value: "https://accounts.douban.com/passport/login?redir=a",
    });
    request
      .mockResolvedValueOnce(new Response(""))
      .mockResolvedValueOnce(login);
    await expect(saveAlbum(session, single)).rejects.toBeInstanceOf(
      AlbumLoginError
    );
    request
      .mockResolvedValueOnce(new Response(""))
      .mockResolvedValueOnce(
        new Response(
          '<form id="uploader-form"><div class="error">名称重复</div></form>'
        )
      );
    await expect(saveAlbum(session, single)).rejects.toThrow("名称重复");
  });

  it.each(["'https://example.org/x'", "'/wrong' + someValue"])(
    "rejects external or computed upload endpoints %s",
    async (value) => {
      const request = serve(html.replace("'/photos/test-upload'", value));
      await expect(loadAlbumSession(signal)).rejects.toThrow("相册");
      expect(request).toHaveBeenCalledOnce();
    }
  );

  it("includes the template's additional hidden fields and respects the native form encoding", async () => {
    const request = serve(
      html
        .replace('method="post"', 'method="post" enctype="multipart/form-data"')
        .replace(
          '<li data-pid="$pid">',
          '<li data-pid="$pid"><input type="hidden" name="selected" value="$pid">'
        )
    );
    const session = await loadAlbumSession(signal);
    request
      .mockResolvedValueOnce(new Response(""))
      .mockResolvedValueOnce(new Response(""))
      .mockResolvedValueOnce(saved());
    await saveAlbum(session, input);
    const body = request.mock.calls[3]?.[1].body;
    expect(body).toBeInstanceOf(FormData);
    expect([...body.getAll("selected")]).toStrictEqual(["23", "17"]);
  });

  it("does not add draft controls to a form that does not contain the upload panel", async () => {
    const request = serve(html.replace('<div id="photo-upload"></div>', ""));
    const session = await loadAlbumSession(signal);
    request
      .mockResolvedValueOnce(new Response(""))
      .mockResolvedValueOnce(saved());
    await saveAlbum(session, { ...input, photos: input.photos.slice(0, 1) });
    expect(request.mock.calls[2]?.[1].body.has("caption-23")).toBeFalsy();
  });

  it.each([
    ["null", null],
    ["0", null],
    ["'0'", "0"],
    ["''", null],
  ])(
    "uses JS truthiness for draft albumid with ALBUM_ID = %s",
    async (literal, expected) => {
      const request = serve(
        html.replace("ALBUM_ID = 0", `ALBUM_ID = ${literal}`)
      );
      const session = await loadAlbumSession(signal);
      request.mockResolvedValueOnce(new Response(""));
      await removePhoto(session, "33");
      expect(request.mock.calls[1]?.[1].body.get("albumid")).toBe(expected);
    }
  );

  it("forgets a deleted slot from the refreshed form after signing in again", async () => {
    const request = serve(
      html.replace(
        '<div id="photo-upload"></div>',
        '<div id="photo-upload"><li class="pic-slot" data-pid="42"></li></div>'
      )
    );
    const session = await loadAlbumSession(signal);
    request.mockResolvedValueOnce(new Response(""));
    await removePhoto(session, "42");
    expect(session.form.querySelector(".pic-slot")).toBeNull();
  });

  it("does not mix an unrelated pending draft into the new submission", async () => {
    const request = serve(
      html.replace(
        '<div id="photo-upload"></div>',
        '<div id="photo-upload"><li class="pic-slot" data-pid="42"><textarea name="caption-42">旧稿</textarea></li></div>'
      )
    );
    const session = await loadAlbumSession(signal);
    await expect(saveAlbum(session, input)).rejects.toThrow("草稿");
    expect(request).toHaveBeenCalledOnce();
  });

  it("ignores markup posing as upload settings and fails closed on unexpected draft content", async () => {
    const request = serve(
      html.replace(
        "<script>",
        '<script type="text/html">UPLOAD_URL = "/fake";</script><script>'
      )
    );
    const session = await loadAlbumSession(signal);
    expect(session.uploadUrl).toBe("https://www.douban.com/photos/test-upload");
    request.mockResolvedValueOnce(new Response("permission denied"));
    await expect(saveAlbum(session, input)).rejects.toThrow("未确认");
    expect(request).toHaveBeenCalledTimes(2);
  });
});
