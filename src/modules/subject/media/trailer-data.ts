import type { Trailer } from "@/modules/subject/domain";

const trailerId = (href: string): string =>
  new URL(href, "https://movie.douban.com").pathname.match(
    /^\/trailer\/(?<id>\d+)\/?$/u
  )?.groups?.id ?? "";

const trailerChoices = (
  root: ParentNode,
  pageHref: string
): Trailer[] | null => {
  const lists = root.querySelectorAll(
    "#video-list-wp, .mod:has(> .hd > :is(#trailer, #clip, #blooper)) > .video-list"
  );
  if (!lists.length) {
    return null;
  }
  const links = [...lists].flatMap((list) => [
    ...list.querySelectorAll<HTMLAnchorElement>("a.pr-video[href]"),
  ]);
  const trailers = links.flatMap((link) => {
    const url = URL.parse(link.getAttribute("href") ?? "", pageHref);
    if (url?.origin !== "https://movie.douban.com" || !trailerId(url.href)) {
      return [];
    }
    url.hash = "";
    const thumb = link.querySelector("img[src]")?.getAttribute("src");
    return [
      {
        duration: link.querySelector("em")?.textContent.trim() ?? "",
        thumbUrl: thumb ? (URL.parse(thumb, pageHref)?.href ?? "") : "",
        title:
          link.getAttribute("title")?.trim() ||
          link
            .closest("li")
            ?.querySelector("p > a[href]")
            ?.textContent.trim() ||
          link.querySelector("strong")?.textContent.trim() ||
          "预告片",
        trailerPageUrl: url.href,
      },
    ];
  });
  return links.length && !trailers.length ? null : trailers;
};

export { trailerChoices, trailerId };
