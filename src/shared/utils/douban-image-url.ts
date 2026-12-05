const isDoubanImageUrl = (value: unknown): value is string => {
  if (typeof value !== "string") {
    return false;
  }
  try {
    const url = new URL(value);
    return (
      url.protocol === "https:" &&
      /^img\d+\.doubanio\.com$/u.test(url.hostname) &&
      !url.port &&
      !url.username &&
      !url.password
    );
  } catch {
    return false;
  }
};

const retryDoubanImage = (image: HTMLImageElement): boolean => {
  const failedSrc = image.srcset ? image.currentSrc || image.src : image.src;
  if (!isDoubanImageUrl(failedSrc)) {
    return false;
  }
  const url = new URL(failedSrc);
  if (url.hostname === "img1.doubanio.com") {
    return false;
  }
  url.hostname = "img1.doubanio.com";
  image.removeAttribute("srcset");
  image.src = url.href;
  return true;
};

export { isDoubanImageUrl, retryDoubanImage };
