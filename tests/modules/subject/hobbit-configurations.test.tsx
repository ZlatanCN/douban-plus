import { render } from "preact";
import { describe, it, expect, vi, afterEach } from "vitest";

import { getOptions } from "@/domains/subject-discussions/compose-options";
import { getHobbitFields } from "@/domains/subject-discussions/hobbit-record";
import { HobbitRecordForm } from "@/domains/subject-discussions/studio/hobbit-record-form";

vi.mock(import("@/domains/subject-discussions/compose-options"), () => ({
  getOptions: vi.fn<typeof getOptions>(),
}));
// Distinct fields and ordered combinations from all 49 live check-in configurations.
const schema: Record<string, unknown> = {
  checkin_day: {
    field_name: "checkin_day",
    field_type: "date",
    type_keyword: "",
    is_multiple: false,
    required: true,
    display_name: "日期",
    unit: "",
    min_value: null,
    max_value: null,
  },
  book: {
    field_name: "book",
    field_type: "subject_book",
    type_keyword: "book",
    is_multiple: false,
    required: false,
    display_name: "图书",
    unit: "",
    min_value: null,
    max_value: null,
  },
  duration: {
    field_name: "duration",
    field_type: "int",
    type_keyword: "",
    is_multiple: false,
    required: false,
    display_name: "用时",
    unit: "min",
    min_value: 1,
    max_value: null,
  },
  page: {
    field_name: "page",
    field_type: "int",
    type_keyword: "",
    is_multiple: false,
    required: false,
    display_name: "读到",
    unit: "页",
    min_value: 1,
    max_value: null,
  },
  percent: {
    field_name: "percent",
    field_type: "int",
    type_keyword: "",
    is_multiple: false,
    required: false,
    display_name: "进度",
    unit: "%",
    min_value: 0,
    max_value: 100,
  },
  distance: {
    field_name: "distance",
    field_type: "number",
    type_keyword: "",
    is_multiple: false,
    required: false,
    display_name: "距离",
    unit: "km",
    min_value: 0,
    max_value: null,
  },
  calories: {
    field_name: "calories",
    field_type: "int",
    type_keyword: "",
    is_multiple: false,
    required: false,
    display_name: "卡路里",
    unit: "kcal",
    min_value: 1,
    max_value: null,
  },
  elevation_gain: {
    field_name: "elevation_gain",
    field_type: "int",
    type_keyword: "",
    is_multiple: false,
    required: false,
    display_name: "爬升",
    unit: "m",
    min_value: 0,
    max_value: null,
  },
  poi: {
    field_name: "poi",
    field_type: "poi",
    type_keyword: "",
    is_multiple: false,
    required: false,
    display_name: "地点",
    unit: "个",
    min_value: null,
    max_value: null,
  },
  place: {
    field_name: "place",
    field_type: "place",
    type_keyword: "place",
    is_multiple: false,
    required: false,
    display_name: "地点",
    unit: "",
    min_value: null,
    max_value: null,
  },
  monuments: {
    field_name: "monuments",
    field_type: "place",
    type_keyword: "monument",
    is_multiple: true,
    required: false,
    display_name: "古建筑",
    unit: "",
    min_value: null,
    max_value: 20,
  },
  birds: {
    field_name: "birds",
    field_type: "bird",
    type_keyword: "bird",
    is_multiple: true,
    required: false,
    display_name: "鸟种",
    unit: "",
    min_value: null,
    max_value: 100,
  },
  museums: {
    field_name: "museums",
    field_type: "place",
    type_keyword: "museum",
    is_multiple: false,
    required: false,
    display_name: "博物馆",
    unit: "",
    min_value: null,
    max_value: null,
  },
  knitting_project: {
    field_name: "knitting_project",
    field_type: "hobbit_custom_item",
    type_keyword: "custom_item",
    is_multiple: false,
    required: false,
    display_name: "编织项目",
    unit: "",
    min_value: null,
    max_value: null,
  },
  drama: {
    field_name: "drama",
    field_type: "drama",
    type_keyword: "drama",
    is_multiple: false,
    required: false,
    display_name: "舞台剧",
    unit: "",
    min_value: null,
    max_value: null,
  },
  game: {
    field_name: "game",
    field_type: "game",
    type_keyword: "game",
    is_multiple: false,
    required: false,
    display_name: "游戏",
    unit: "个",
    min_value: null,
    max_value: null,
  },
};
const combinations = {
  "checkin_day book duration page percent": ["读书"],
  checkin_day: [
    "养猫",
    "看世界杯",
    "看电影",
    "做饭",
    "做手帐",
    "养狗",
    "玩AI",
    "养生",
    "装扮房间",
    "喝咖啡",
    "做收纳",
    "养花",
    "管理体重",
    "控糖",
    "写诗",
    "看脱口秀",
    "玩数码",
    "弹吉他",
  ],
  "checkin_day duration distance calories elevation_gain poi": ["徒步"],
  "checkin_day place": ["逛公园"],
  "checkin_day monuments": ["看古建筑"],
  "checkin_day birds poi duration": ["观鸟"],
  "checkin_day poi": ["摄影", "旅行", "观察植物", "逛书店"],
  "checkin_day museums": ["逛博物馆"],
  "checkin_day duration": ["学外语", "穿搭", "拼豆", "画画", "练字", "做木雕"],
  "checkin_day place duration": ["看展览"],
  "checkin_day duration calories": ["练力量"],
  "checkin_day knitting_project duration percent": ["织毛线"],
  "checkin_day duration distance elevation_gain calories poi": ["骑行"],
  "checkin_day duration poi drama": ["看话剧"],
  "checkin_day game duration": ["玩Switch", "玩游戏"],
  "checkin_day duration distance calories": ["跑步", "做运动"],
  "checkin_day poi duration": ["观虫", "攀岩", "滑雪"],
  "checkin_day calories": ["吃美食"],
  "checkin_day duration calories poi": ["跳舞", "打网球"],
};
const root = document.createElement("div");
describe("discussion check-in configuration", () => {
  afterEach(() => render(null, root));

  it.each(Object.entries(combinations))("%s — %j", async (names) => {
    vi.mocked(getOptions).mockResolvedValueOnce({
      record_fields: names.split(" ").map((name) => schema[name]),
    });
    const fields = await getHobbitFields({ ck: "test", id: "42" });
    render(
      <HobbitRecordForm
        id="42"
        ck="test"
        fields={fields}
        values={{}}
        onChange={vi.fn<() => void>()}
      />,
      root
    );
    expect(root.querySelectorAll(".rec-field")).toHaveLength(fields.length);
    for (const field of fields) {
      expect(root.querySelector(`[aria-label^="${field.label}"]`)).toBeTruthy();
    }
    expect(root.querySelectorAll(".rec-city")).toHaveLength(
      fields.filter((field) => field.type === "poi").length
    );
    expect(root.querySelectorAll('[role="combobox"]')).toHaveLength(
      fields.filter((field) => field.type === "poi" || field.keyword).length
    );
  });
});
