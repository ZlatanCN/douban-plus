import { afterEach, describe, expect, it, vi } from "vitest";

import {
  deletePhoto,
  readUploadMetadata,
  readUploadSession,
  safePhotoUploadHref,
  submitUploadMetadata,
  uploadPhoto,
} from "@/domains/photo-upload/upload-api";

const origin = "https://movie.douban.com";
const subjectHref = `${origin}/subject/1292052/`;
const uploadHref = `${subjectHref}mupload`;
const signal = () => new AbortController().signal;
const sessionHtml = `
  <form id="upload" action="/photos/edit_upload" method="post" enctype="multipart/form-data">
    <input type="hidden" name="ck" value="fixture-ck">
    <input type="hidden" name="photo_ids" value="" id="uploadFiles">
    <input type="hidden" name="subject_id" value="1292052">
  </form>
  <script>
    window.request_params = {
      subject_id: "1292052",
      upload_auth_token: "fixture-token",
      uid: "fixture-user",
      category: "photo",
    };
    window.upload_url = "/j/addphoto";
    window.delete_url = "/j/deletephoto";
  </script>`;

const response = (body: string, url: string, status = 200) => {
  const result = new Response(body, { status });
  Object.defineProperty(result, "url", { value: url });
  return result;
};

const mockFetch = (...responses: Response[]) => {
  const fetchMock = vi.fn<typeof fetch>();
  for (const result of responses) {
    fetchMock.mockResolvedValueOnce(result);
  }
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
};

const mockUpload = () => {
  const open =
    vi.fn<
      (
        method: string,
        url: string | URL,
        async?: boolean,
        username?: string | null,
        password?: string | null
      ) => void
    >();
  const send = vi.fn<XMLHttpRequest["send"]>();
  const abort = vi.fn<XMLHttpRequest["abort"]>();
  vi.stubGlobal(
    "XMLHttpRequest",
    class extends XMLHttpRequest {
      override readonly open = open;
      override readonly send = send;
      override readonly abort = abort;
    }
  );
  return {
    open,
    send,
    abort,
    get xhr() {
      const [request] = send.mock.contexts;
      if (!(request instanceof XMLHttpRequest)) {
        throw new TypeError("Expected an upload request");
      }
      return request;
    },
  };
};

const finishUpload = (xhr: XMLHttpRequest, body: string, status = 200) => {
  Object.defineProperties(xhr, {
    status: { value: status },
    responseURL: { value: `${origin}/j/addphoto` },
    responseText: { value: body },
  });
  xhr.dispatchEvent(new Event("load"));
};

const photo = () =>
  new File(["image bytes"], "photo.webp", { type: "image/webp" });

describe("native photo upload API", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("resolves a native upload link on the movie origin", () => {
    expect(safePhotoUploadHref("mupload", subjectHref)).toBe(uploadHref);
  });

  it.each([
    "",
    "http://movie.douban.com/subject/1292052/mupload",
    "https://movie.douban.com:8443/subject/1292052/mupload",
    "https://user@movie.douban.com/subject/1292052/mupload",
    "https://movie.douban.com.example/subject/1292052/mupload",
    "/subject/1292052/mupload?next=/",
    "/subject/1292052/mupload#upload",
    "/subject/not-a-number/mupload",
  ])("rejects an invalid upload link (%s)", (href) => {
    expect(safePhotoUploadHref(href, subjectHref)).toBe("");
  });

  it("reads the native session using same-origin credentials", async () => {
    const fetchMock = mockFetch(response(sessionHtml, uploadHref));
    const abortSignal = signal();

    await expect(
      readUploadSession(uploadHref, abortSignal)
    ).resolves.toMatchObject({
      subjectId: "1292052",
    });
    expect(fetchMock).toHaveBeenCalledWith(
      uploadHref,
      expect.objectContaining({
        credentials: "same-origin",
        signal: expect.any(AbortSignal),
      })
    );
  });

  it("recognizes the native login destination", async () => {
    mockFetch(
      response("<form></form>", "https://accounts.douban.com/passport/login")
    );
    await expect(readUploadSession(uploadHref, signal())).resolves.toBeNull();
  });

  it.each([
    ["<h1>暂时无法上传</h1>", uploadHref, 200],
    [sessionHtml, uploadHref, 403],
    [sessionHtml, `${origin}/subject/1/mupload`, 200],
    [
      sessionHtml.replace("/j/addphoto", "https://example.test/j/addphoto"),
      uploadHref,
      200,
    ],
    [sessionHtml.replace('value="1292052"', 'value="1"'), uploadHref, 200],
  ])(
    "rejects a failed or inconsistent bootstrap response (%#)",
    async (html, url, status) => {
      mockFetch(response(html, url, status));
      await expect(readUploadSession(uploadHref, signal())).rejects.toThrow(
        /表单|接口/u
      );
    }
  );

  const loadSession = async (...responses: Response[]) => {
    const fetchMock = mockFetch(
      response(sessionHtml, uploadHref),
      ...responses
    );
    const session = await readUploadSession(uploadHref, signal());
    if (!session) {
      throw new Error("Expected an authenticated fixture session");
    }
    return { fetchMock, session };
  };

  it("uploads native multipart fields and reports only determinate progress", async () => {
    const { session } = await loadSession();
    const request = mockUpload();
    const onProgress = vi.fn<(percentage: number) => void>();
    const pending = uploadPhoto(session, photo(), signal(), onProgress);

    const { open, send, xhr } = request;
    const body = send.mock.calls[0]?.[0];
    expect(open).toHaveBeenCalledWith("POST", `${origin}/j/addphoto`);
    expect(body).toBeInstanceOf(FormData);
    expect(Object.fromEntries((body as FormData).entries())).toStrictEqual({
      subject_id: "1292052",
      upload_auth_token: "fixture-token",
      uid: "fixture-user",
      category: "photo",
      ck: "fixture-ck",
      file: expect.objectContaining({ name: "photo.webp" }),
    });
    xhr.upload.dispatchEvent(
      new ProgressEvent("progress", { loaded: 4, total: 10 })
    );
    xhr.upload.dispatchEvent(
      new ProgressEvent("progress", {
        lengthComputable: true,
        loaded: 4,
        total: 10,
      })
    );
    finishUpload(xhr, '{"id":42}');
    expect(onProgress.mock.calls).toStrictEqual([[40]]);
    await expect(pending).resolves.toBe("42");
  });

  it.each([
    ['{"id":"42","error":20}', 200],
    ['{"id":"42"}', 500],
    ['{"id":"42|43"}', 200],
    ["<html>请登录</html>", 200],
  ])("rejects non-successful upload responses (%#)", async (body, status) => {
    const { session } = await loadSession();
    const request = mockUpload();
    const pending = uploadPhoto(
      session,
      photo(),
      signal(),
      vi.fn<(percentage: number) => void>()
    );
    finishUpload(request.xhr, body, status);
    await expect(pending).rejects.toThrow("豆瓣未确认图片上传成功");
  });

  it("aborts the upload and ignores late progress", async () => {
    const { session } = await loadSession();
    const request = mockUpload();
    const controller = new AbortController();
    const onProgress = vi.fn<(percentage: number) => void>();
    const pending = uploadPhoto(
      session,
      photo(),
      controller.signal,
      onProgress
    );
    controller.abort();
    request.xhr.upload.dispatchEvent(
      new ProgressEvent("progress", {
        lengthComputable: true,
        loaded: 4,
        total: 10,
      })
    );
    await expect(pending).rejects.toMatchObject({ name: "AbortError" });
    expect(request.abort).toHaveBeenCalledOnce();
    expect(onProgress).not.toHaveBeenCalled();
  });

  it("deletes a draft using the literal page ID from the native bundle", async () => {
    const { fetchMock, session } = await loadSession(
      response('{"r":0}', `${origin}/j/deletephoto`)
    );
    const abortSignal = signal();
    await deletePhoto(session, "42", abortSignal);
    expect(fetchMock).toHaveBeenLastCalledWith(`${origin}/j/deletephoto`, {
      method: "POST",
      body: new URLSearchParams({
        page_id: `\${subject.id}`,
        photo_id: "42",
        ck: "fixture-ck",
      }),
      credentials: "same-origin",
      mode: "same-origin",
      redirect: "error",
      signal: expect.any(AbortSignal),
    });
  });

  it.each(['{"r":1}', '{"r":"0"}', "<html>请登录</html>"])(
    "requires the native delete acknowledgement (%#)",
    async (body) => {
      const { session } = await loadSession(
        response(body, `${origin}/j/deletephoto`)
      );
      await expect(deletePhoto(session, "42", signal())).rejects.toThrow(
        "豆瓣未确认图片草稿已删除"
      );
    }
  );

  const editHref = `${origin}/photos/edit_upload`;
  const finishHref = `${origin}/photos/finish_upload`;
  const galleryHref = `${subjectHref}all_photos`;
  const metadataHtml = `
  <form id="info-setting" method="post" action="/photos/finish_upload">
    <input type="hidden" name="ck" value="step-two-ck">
    <input type="hidden" name="photo_ids" value="42|43">
    <input type="hidden" name="subject_id" value="1292052">
    <input type="hidden" name="personage_id" value="">
    <div class="upload-info">
      <div class="item">
        <div class="info-pic"><img src="//img1.doubanio.com/sample.webp" alt="海报"></div>
        <select name="type-42"><option value="">请选择</option><optgroup label="海报"><option value="R-o" selected>海报</option></optgroup><optgroup label="剧照"><option value="S-o">剧照</option></optgroup></select>
        <select name="country-42"><option value="">请选择</option><option value="CN" selected>中国大陆</option><option value="add">我来补充</option></select>
        <textarea name="desc-42">海报 &amp; 说明</textarea>
      </div>
      <div class="item">
        <select name="type-43"><optgroup label="剧照"><option value="S-o" selected>剧照</option></optgroup></select>
        <textarea name="desc-43"></textarea>
      </div>
    </div>
  </form>`;

  const loadMetadata = async (...responses: Response[]) => {
    const { fetchMock, session } = await loadSession(
      response(metadataHtml, editHref),
      ...responses
    );
    const metadata = await readUploadMetadata(session, ["42", "43"], signal());
    return { fetchMock, metadata };
  };

  it("opens Step 2 with a leading pipe and parses native labels and values", async () => {
    const { fetchMock, metadata } = await loadMetadata();
    const request = fetchMock.mock.lastCall?.[1];
    expect(request).toMatchObject({
      method: "POST",
      credentials: "same-origin",
      mode: "same-origin",
      redirect: "error",
    });
    if (!(request?.body instanceof FormData)) {
      throw new TypeError("Expected a multipart body");
    }
    expect(Object.fromEntries(request.body)).toStrictEqual({
      ck: "fixture-ck",
      photo_ids: "|42|43",
      subject_id: "1292052",
    });
    expect(metadata.entries).toMatchObject([
      {
        id: "42",
        src: "https://img1.doubanio.com/sample.webp",
        name: "海报",
        type: "R-o",
        country: "CN",
        customCountry: "",
        description: "海报 & 说明",
        typeGroups: [
          { label: "", options: [{ value: "", label: "请选择" }] },
          {
            label: "海报",
            options: [{ value: "R-o", label: "海报" }],
          },
          {
            label: "剧照",
            options: [{ value: "S-o", label: "剧照" }],
          },
        ],
        countries: [
          { value: "", label: "请选择" },
          { value: "CN", label: "中国大陆" },
          { value: "add", label: "我来补充" },
        ],
      },
      { id: "43", type: "S-o", country: "", countries: [], description: "" },
    ]);
  });

  it.each([
    metadataHtml.replace(
      'action="/photos/finish_upload"',
      'action="https://example.test/photos/finish_upload"'
    ),
    metadataHtml.replace('value="42|43"', 'value="42"'),
    metadataHtml.replace('name="type-43"', 'name="type-99"'),
    '<form action="https://accounts.douban.com/passport/login"></form>',
  ])("rejects invalid metadata forms (%#)", async (html) => {
    const { session } = await loadSession(response(html, editHref));
    await expect(
      readUploadMetadata(session, ["42", "43"], signal())
    ).rejects.toThrow(/图片信息/u);
  });

  it("submits URL-encoded metadata and accepts a return to the subject gallery", async () => {
    const { fetchMock, metadata } = await loadMetadata(
      response('<main id="content">作品图片</main>', galleryHref)
    );
    const entries = metadata.entries.map((entry) =>
      entry.id === "42"
        ? { ...entry, type: "S-o", country: "add", description: "最终 & 说明" }
        : entry
    );
    const abortSignal = signal();
    await submitUploadMetadata(metadata, entries, abortSignal);

    expect(fetchMock).toHaveBeenLastCalledWith(finishHref, {
      body: new URLSearchParams({
        ck: "step-two-ck",
        photo_ids: "42|43",
        subject_id: "1292052",
        personage_id: "",
        "type-42": "S-o",
        "country-42": "",
        "desc-42": "最终 & 说明",
        "type-43": "S-o",
        "desc-43": "",
      }),
      credentials: "same-origin",
      method: "POST",
      mode: "same-origin",
      signal: expect.any(AbortSignal),
    });
  });

  it.each([
    [metadataHtml, finishHref],
    [metadataHtml, galleryHref],
    [
      '<form action="https://accounts.douban.com/passport/login"></form>',
      galleryHref,
    ],
    ["<main>OK</main>", `${origin}/subject/1/all_photos`],
    ["<main>OK</main>", `${subjectHref}mupload`],
    ["<main>OK</main>", `https://example.test/subject/1292052/all_photos`],
  ])(
    "rejects submit responses without evidence of success (%#)",
    async (html, url) => {
      const { metadata } = await loadMetadata(response(html, url));
      await expect(
        submitUploadMetadata(metadata, metadata.entries, signal())
      ).rejects.toThrow("豆瓣未确认图片信息提交成功");
    }
  );

  it("submits custom country text in the corresponding country field", async () => {
    const { fetchMock, metadata } = await loadMetadata(
      response('<main id="content">作品图片</main>', galleryHref)
    );
    const entries = metadata.entries.map((entry) =>
      entry.id === "42"
        ? { ...entry, country: "add", customCountry: " 巴西 " }
        : entry
    );
    await submitUploadMetadata(metadata, entries, signal());
    const body = fetchMock.mock.lastCall?.[1]?.body;
    expect(body).toBeInstanceOf(URLSearchParams);
    expect((body as URLSearchParams).get("country-42")).toBe("巴西");
  });

  it("rejects a blank custom country before submitting metadata", async () => {
    const { fetchMock, metadata } = await loadMetadata();
    const entries = metadata.entries.map((entry) =>
      entry.id === "42"
        ? { ...entry, country: "add", customCountry: " " }
        : entry
    );
    await expect(
      submitUploadMetadata(metadata, entries, signal())
    ).rejects.toThrow("请填写国家或地区");
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});
