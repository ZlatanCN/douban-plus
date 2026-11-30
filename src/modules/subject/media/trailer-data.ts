import type { Trailer } from "@/modules/subject/domain";

const trailerId = (href: string): string =>
  new URL(href, "https://movie.douban.com").pathname.match(
    /^\/trailer\/(?<id>\d+)\/?$/u
  )?.groups?.id ?? "";

const trailerChoices = (doc: Document, pageHref: string): Trailer[] =>
  [
    ...doc.querySelectorAll<HTMLAnchorElement>(
      "#video-list-wp a.pr-video[href]"
    ),
  ].flatMap((link) => {
    const url = URL.parse(link.getAttribute("href") ?? "", pageHref);
    if (url?.origin !== "https://movie.douban.com" || !trailerId(url.href)) {
      return [];
    }
    url.hash = "";
    return [
      {
        duration: link.querySelector("em")?.textContent.trim() ?? "",
        thumbUrl: link.querySelector("img")?.getAttribute("src") ?? "",
        title:
          link.getAttribute("title") ||
          link.querySelector("strong")?.textContent.trim() ||
          "预告片",
        trailerPageUrl: url.href,
      },
    ];
  });

export { trailerChoices, trailerId };
