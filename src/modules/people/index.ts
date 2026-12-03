import type { PageMount } from "@/shared/runtime/page-mount";

import { isPeopleHomepage, mountPeople } from "./runtime/mount";

const peoplePage: PageMount = {
  matches: isPeopleHomepage,
  mount: mountPeople,
};

export { isPeopleHomepage, mountPeople, peoplePage };
