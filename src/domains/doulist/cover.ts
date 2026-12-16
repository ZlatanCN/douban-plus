const cropCover = async (
  image: HTMLImageElement,
  position: number,
  format: "jpeg" | "png" = "jpeg"
) => {
  const { naturalHeight: height, naturalWidth: width } = image;
  const square = Math.min(width, height);
  const canvas = document.createElement("canvas");
  const size = format === "png" ? 320 : Math.min(square, 800);
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext("2d");
  if (!context || !size) {
    throw new Error("无法读取这张封面");
  }
  context.fillStyle = "white";
  context.fillRect(0, 0, size, size);
  context.drawImage(
    image,
    ((width - square) * position) / 100,
    ((height - square) * position) / 100,
    square,
    square,
    0,
    0,
    size,
    size
  );
  // oxlint-disable-next-line promise/avoid-new -- canvas.toBlob reports its result through a callback.
  const blob = await new Promise<Blob | null>((resolve) => {
    canvas.toBlob(
      (value) => {
        resolve(value);
      },
      `image/${format}`,
      0.8
    );
  });
  if (!blob) {
    throw new Error("无法生成封面");
  }
  return new File([blob], format === "png" ? "image.png" : "cover.jpg", {
    type: blob.type,
  });
};

const coverPosition = (width: number, height: number, position: number) =>
  width > height ? `${position}% 50%` : `50% ${position}%`;

export { coverPosition, cropCover };
