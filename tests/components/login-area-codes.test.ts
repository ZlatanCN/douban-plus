// @vitest-environment node

import { describe, expect, it } from "vitest";

import {
  AREA_CODES,
  DEFAULT_AREA_CODE,
  filterAreaCodes,
} from "@/shared/components/login-modal/area-codes";

describe("area-codes", () => {
  it("exposes all 29 official Douban country/region calling codes with +86 default", () => {
    const dialCodes = new Set(AREA_CODES.map((entry) => entry.code));
    expect({
      count: AREA_CODES.length,
      defaultEntry: DEFAULT_AREA_CODE,
      hasExpected:
        dialCodes.has("+852") &&
        dialCodes.has("+886") &&
        dialCodes.has("+370") &&
        dialCodes.has("+971"),
    }).toStrictEqual({
      count: 29,
      defaultEntry: { code: "+86", iso: "CN", name: "中国大陆" },
      hasExpected: true,
    });
  });

  it("filters by Chinese region name, ISO code, or dial code with or without plus", () => {
    expect({
      all: filterAreaCodes("").length,
      china: filterAreaCodes("中国").map((entry) => entry.iso),
      empty: filterAreaCodes("no-such-region"),
      hk: filterAreaCodes("852").map((entry) => entry.iso),
      jp: filterAreaCodes("jp").map((entry) => entry.code),
      plusJp: filterAreaCodes("+81").map((entry) => entry.iso),
    }).toStrictEqual({
      all: 29,
      china: ["CN", "HK", "MO", "TW"],
      empty: [],
      hk: ["HK"],
      jp: ["+81"],
      plusJp: ["JP"],
    });
  });
});
