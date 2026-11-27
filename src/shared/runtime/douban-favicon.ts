const DOUBAN_FAVICON_URL = "https://img3.doubanio.com/favicon.ico";

const setSharedDoubanFavicon = (doc: Document): void => {
  const iconLinks = [
    ...doc.head.querySelectorAll<HTMLLinkElement>('link[rel~="icon"]'),
  ];
  if (iconLinks.length === 0) {
    const iconLink = doc.createElement("link");
    iconLink.rel = "shortcut icon";
    doc.head.append(iconLink);
    iconLinks.push(iconLink);
  }

  for (const iconLink of iconLinks) {
    iconLink.href = DOUBAN_FAVICON_URL;
    iconLink.type = "image/x-icon";
  }
};

export { setSharedDoubanFavicon };
