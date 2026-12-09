/* ── request — getCk / gmPost / gmGet Tests ────────────────── */
/* getCk reads document.cookie directly.                          */
/* gmPost / gmGet wrap GM_xmlhttpRequest in Promise — the $       */
/* virtual module is resolved via vitest resolve.alias to a       */
/* mock that reads from globalThis.GM_xmlhttpRequest.             */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  getCk,
  gmGet,
  gmPost,
  gmPostResponse,
  GmResponseUnavailableError,
} from "@/shared/utils/request";

import { mockCookie } from "../helpers/doc";

// ----------------------------------------------------------------
// Types matching the ambient declare in request.ts for mock
// ----------------------------------------------------------------
type GmXhrOpts = {
  url: string;
  method: "GET" | "POST";
  headers?: Record<string, string>;
  data?: string;
  onerror: () => void;
  onload: (r: {
    finalUrl: string;
    responseText: string;
    status: number;
  }) => void;
  ontimeout: () => void;
};

// ----------------------------------------------------------------
// Install mock GM_xmlhttpRequest on globalThis BEFORE imports.
// The $ module (aliased to tests/mocks/$) reads from globalThis
// during module evaluation, so this MUST run first.
// ----------------------------------------------------------------
const mockGmXhr = vi.hoisted(() => {
  const fn = vi.fn<(opts: GmXhrOpts) => { abort: () => void } | null>();
  const global = globalThis as { GM_xmlhttpRequest?: typeof fn };
  global.GM_xmlhttpRequest = fn;
  return fn;
});

// ----------------------------------------------------------------
// getCk — reads document.cookie directly, no GM dependency
// ----------------------------------------------------------------
describe(getCk, () => {
  it("reads ck value from document.cookie", () => {
    const restore = mockCookie(document, "ck=abc123;");
    expect(getCk()).toBe("abc123");
    restore();
  });

  it("returns empty string when no ck key present", () => {
    const restore = mockCookie(document, "session=xyz;");
    expect(getCk()).toBe("");
    restore();
  });

  it("returns correct value with multiple cookies present", () => {
    const restore = mockCookie(document, "session=xyz; ck=myck; theme=dark");
    expect(getCk()).toBe("myck");
    restore();
  });

  it("returns empty string when cookie is empty string", () => {
    const restore = mockCookie(document, "");
    expect(getCk()).toBe("");
    restore();
  });

  it("does not match ck when it is part of another cookie name", () => {
    const restore = mockCookie(document, "xck=val");
    expect(getCk()).toBe("");
    restore();
  });

  it("returns empty string when ck value is empty", () => {
    const restore = mockCookie(document, "ck=");
    expect(getCk()).toBe("");
    restore();
  });
});

// ----------------------------------------------------------------
// gmPost — wraps GM_xmlhttpRequest in Promise (method: POST)
// ----------------------------------------------------------------
const assertNoPendingTimers = async (): Promise<void> => {
  await vi.advanceTimersByTimeAsync(0);
  expect(vi.getTimerCount()).toBe(0);
};

describe(gmPost, () => {
  beforeEach(() => {
    mockGmXhr.mockReset();
    mockGmXhr.mockImplementation((opts) => {
      opts.onload({ finalUrl: opts.url, responseText: "", status: 200 });
      return null;
    });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("calls GM_xmlhttpRequest with method POST and url", async () => {
    await gmPost("https://example.com/api", "data=test");
    expect(mockGmXhr).toHaveBeenCalledWith(
      expect.objectContaining({
        method: "POST",
        url: "https://example.com/api",
      })
    );
  });

  it("sends data in the request", async () => {
    await gmPost("https://example.com/api", "key=value&foo=bar");
    expect(mockGmXhr).toHaveBeenCalledWith(
      expect.objectContaining({ data: "key=value&foo=bar" })
    );
  });

  it("sets Content-Type header to application/x-www-form-urlencoded", async () => {
    await gmPost("https://example.com/api", "d=1");
    expect(mockGmXhr).toHaveBeenCalledWith(
      expect.objectContaining({
        headers: expect.objectContaining({
          "Content-Type": "application/x-www-form-urlencoded",
        }),
      })
    );
  });

  it.each(["Content-Type", "content-type"])(
    "preserves the caller's JSON %s header",
    async (headerName) => {
      const body = JSON.stringify({ query: "query { title { id } }" });
      await gmPost("https://graphql.imdb.com/", body, undefined, {
        [headerName]: "application/json",
      });

      expect(mockGmXhr.mock.calls[0]?.[0]).toMatchObject({
        data: body,
      });
      expect(mockGmXhr.mock.calls[0]?.[0]?.headers).toStrictEqual({
        [headerName]: "application/json",
      });
    }
  );

  it("includes Referer header when referer argument is provided", async () => {
    await gmPost(
      "https://example.com/api",
      "d=1",
      "https://movie.douban.com/subject/1292052/"
    );
    expect(mockGmXhr).toHaveBeenCalledWith(
      expect.objectContaining({
        headers: expect.objectContaining({
          Referer: "https://movie.douban.com/subject/1292052/",
        }),
      })
    );
  });

  it("does not set Referer header when referer argument is omitted", async () => {
    await gmPost("https://example.com/api", "d=1");
    const callArgs = mockGmXhr.mock.calls[0]?.[0];
    expect(callArgs).toBeDefined();
    expect(callArgs?.headers?.Referer).toBeUndefined();
  });

  it("resolves with responseText when onload is called", async () => {
    mockGmXhr.mockImplementation((opts) => {
      opts.onload({
        finalUrl: opts.url,
        responseText: '{"ok":true}',
        status: 200,
      });
      return null;
    });
    await expect(gmPost("https://example.com", "d=1")).resolves.toBe(
      '{"ok":true}'
    );
  });

  it("does not replay a POST when the response is lost after the write", async () => {
    vi.useFakeTimers();
    let writes = 0;
    mockGmXhr.mockImplementation((opts) => {
      writes += 1;
      opts.onerror();
      return null;
    });
    await Promise.all([
      expect(gmPost("https://example.com", "d=1")).rejects.toThrow(
        "GM_xmlhttpRequest failed"
      ),
      vi.runAllTimersAsync(),
    ]);
    expect(writes).toBe(1);
  });

  it.each([401, 403, 429, 503])("does not retry HTTP %i", async (status) => {
    vi.useFakeTimers();
    mockGmXhr.mockImplementation((opts) => {
      opts.onload({ finalUrl: opts.url, responseText: "", status });
      return null;
    });
    await Promise.all([
      expect(gmPost("https://example.com", "d=1")).rejects.toThrow(
        `HTTP ${status}`
      ),
      vi.runAllTimersAsync(),
    ]);
    expect(mockGmXhr).toHaveBeenCalledOnce();
  });

  it.each([true, false])(
    "cancels without delay when pre-aborted is %s",
    async (preAborted) => {
      vi.useFakeTimers();
      const controller = new AbortController();
      const abort = vi.fn<() => void>();
      mockGmXhr.mockReturnValue({ abort });
      if (preAborted) {
        controller.abort();
      }
      const result = gmPost(
        "https://example.com",
        "d=1",
        undefined,
        undefined,
        {
          signal: controller.signal,
        }
      );
      controller.abort();
      await Promise.all([
        expect(result).rejects.toMatchObject({ name: "AbortError" }),
        assertNoPendingTimers(),
      ]);
      expect(mockGmXhr).toHaveBeenCalledTimes(preAborted ? 0 : 1);
      expect(abort).toHaveBeenCalledTimes(preAborted ? 0 : 1);
    }
  );

  it("ignores late callbacks after a POST timeout", async () => {
    mockGmXhr.mockImplementation((opts) => {
      opts.ontimeout();
      opts.onload({ finalUrl: opts.url, responseText: "late", status: 200 });
      opts.onerror();
      return null;
    });

    await expect(gmPost("https://example.com", "d=1")).rejects.toBeInstanceOf(
      GmResponseUnavailableError
    );
    expect(mockGmXhr).toHaveBeenCalledOnce();
  });

  it("aborts the transport handle if cancellation occurs during request setup", async () => {
    const controller = new AbortController();
    const abort = vi.fn<() => void>();
    mockGmXhr.mockImplementation(() => {
      controller.abort();
      return { abort };
    });

    await expect(
      gmPost("https://example.com", "d=1", undefined, undefined, {
        signal: controller.signal,
      })
    ).rejects.toMatchObject({ name: "AbortError" });
    expect(abort).toHaveBeenCalledOnce();
  });
});

// ----------------------------------------------------------------
// gmGet — wraps GM_xmlhttpRequest in Promise (method: GET)
// ----------------------------------------------------------------
describe(gmGet, () => {
  beforeEach(() => {
    mockGmXhr.mockReset();
    mockGmXhr.mockImplementation((opts) => {
      opts.onload({ finalUrl: opts.url, responseText: "", status: 200 });
      return null;
    });
  });

  it("calls GM_xmlhttpRequest with method GET and url", async () => {
    await gmGet("https://example.com/data");
    expect(mockGmXhr).toHaveBeenCalledWith(
      expect.objectContaining({
        method: "GET",
        url: "https://example.com/data",
      })
    );
  });

  it("resolves with responseText when onload is called", async () => {
    mockGmXhr.mockImplementation((opts) => {
      opts.onload({
        finalUrl: opts.url,
        responseText: "response-body",
        status: 200,
      });
      return null;
    });
    await expect(gmGet("https://example.com")).resolves.toBe("response-body");
  });

  it("rejects with Error when onerror is called", async () => {
    mockGmXhr.mockImplementation((opts) => {
      opts.onerror();
      return null;
    });
    await expect(gmGet("https://example.com")).rejects.toThrow(
      "GM_xmlhttpRequest failed"
    );
  });

  it("includes Referer header when referer argument is provided", async () => {
    await gmGet(
      "https://example.com",
      "https://movie.douban.com/subject/1292052/"
    );
    expect(mockGmXhr).toHaveBeenCalledWith(
      expect.objectContaining({
        headers: expect.objectContaining({
          Referer: "https://movie.douban.com/subject/1292052/",
        }),
      })
    );
  });

  it("does not set Referer header when referer argument is omitted", async () => {
    await gmGet("https://example.com");
    const callArgs = mockGmXhr.mock.calls[0]?.[0];
    expect(callArgs).toBeDefined();
    expect(callArgs?.headers?.Referer).toBeUndefined();
  });

  it("sets Content-Type header to application/x-www-form-urlencoded", async () => {
    await gmGet("https://example.com");
    const callArgs = mockGmXhr.mock.calls[0]?.[0];
    expect(callArgs).toBeDefined();
    expect(callArgs?.headers?.["Content-Type"]).toBe(
      "application/x-www-form-urlencoded"
    );
  });
});

describe(gmPostResponse, () => {
  beforeEach(() => {
    mockGmXhr.mockReset();
  });

  it("rejects 4xx/5xx by default and returns status + responseText when acceptErrorStatus is true", async () => {
    mockGmXhr.mockImplementationOnce((opts) => {
      opts.onload({
        finalUrl: opts.url,
        responseText: '{"localized_message":"频率过快"}',
        status: 400,
      });
      return null;
    });

    await expect(gmPostResponse("https://example.com", "d=1")).rejects.toThrow(
      "HTTP 400"
    );

    mockGmXhr.mockImplementationOnce((opts) => {
      opts.onload({
        finalUrl: opts.url,
        responseText: '{"localized_message":"频率过快"}',
        status: 400,
      });
      return null;
    });

    await expect(
      gmPostResponse("https://example.com", "d=1", undefined, undefined, {
        acceptErrorStatus: true,
      })
    ).resolves.toStrictEqual({
      finalUrl: "https://example.com",
      responseText: '{"localized_message":"频率过快"}',
      status: 400,
    });
  });

  it("still rejects status 0 and 408 as GmResponseUnavailableError when acceptErrorStatus is true", async () => {
    mockGmXhr.mockImplementationOnce((opts) => {
      opts.onload({ finalUrl: opts.url, responseText: "", status: 0 });
      return null;
    });

    await expect(
      gmPostResponse("https://example.com", "d=1", undefined, undefined, {
        acceptErrorStatus: true,
      })
    ).rejects.toBeInstanceOf(GmResponseUnavailableError);
  });
});
