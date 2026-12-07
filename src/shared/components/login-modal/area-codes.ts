type AreaCodeEntry = {
  code: string;
  iso: string;
  name: string;
};

const DEFAULT_AREA_CODE: AreaCodeEntry = {
  code: "+86",
  iso: "CN",
  name: "中国大陆",
};

const AREA_CODES: readonly AreaCodeEntry[] = [
  DEFAULT_AREA_CODE,
  { code: "+852", iso: "HK", name: "中国香港" },
  { code: "+853", iso: "MO", name: "中国澳门" },
  { code: "+886", iso: "TW", name: "中国台湾" },
  { code: "+81", iso: "JP", name: "日本" },
  { code: "+82", iso: "KR", name: "韩国" },
  { code: "+65", iso: "SG", name: "新加坡" },
  { code: "+66", iso: "TH", name: "泰国" },
  { code: "+60", iso: "MY", name: "马来西亚" },
  { code: "+1", iso: "US", name: "美国" },
  { code: "+1", iso: "CA", name: "加拿大" },
  { code: "+61", iso: "AU", name: "澳大利亚" },
  { code: "+44", iso: "GB", name: "英国" },
  { code: "+49", iso: "DE", name: "德国" },
  { code: "+33", iso: "FR", name: "法国" },
  { code: "+7", iso: "RU", name: "俄罗斯" },
  { code: "+91", iso: "IN", name: "印度" },
  { code: "+64", iso: "NZ", name: "新西兰" },
  { code: "+39", iso: "IT", name: "意大利" },
  { code: "+31", iso: "NL", name: "荷兰" },
  { code: "+34", iso: "ES", name: "西班牙" },
  { code: "+46", iso: "SE", name: "瑞典" },
  { code: "+43", iso: "AT", name: "奥地利" },
  { code: "+41", iso: "CH", name: "瑞士" },
  { code: "+370", iso: "LT", name: "立陶宛" },
  { code: "+63", iso: "PH", name: "菲律宾" },
  { code: "+62", iso: "ID", name: "印度尼西亚" },
  { code: "+84", iso: "VN", name: "越南" },
  { code: "+971", iso: "AE", name: "阿联酋" },
];

const filterAreaCodes = (query: string): AreaCodeEntry[] => {
  const normalized = query.trim().toLowerCase();
  if (!normalized) {
    return [...AREA_CODES];
  }
  const digits = normalized.replace(/^\+/u, "");
  return AREA_CODES.filter(
    (entry) =>
      entry.name.toLowerCase().includes(normalized) ||
      entry.iso.toLowerCase().includes(normalized) ||
      entry.code.toLowerCase().includes(normalized) ||
      (digits !== "" && entry.code.slice(1).includes(digits))
  );
};

export { AREA_CODES, DEFAULT_AREA_CODE, filterAreaCodes };
export type { AreaCodeEntry };
