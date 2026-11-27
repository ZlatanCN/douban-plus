const createPhotoUploadFrame = (
  doc: Document,
  title: string
): HTMLIFrameElement => {
  // The validated same-origin FilePond flow requires scripted uploads/forms.
  // eslint-disable-next-line react/iframe-missing-sandbox -- Native upload scripts need the same-origin document and form submission.
  const frame = doc.createElement("iframe");
  frame.title = title;
  frame.referrerPolicy = "same-origin";
  frame.setAttribute("sandbox", "allow-forms allow-scripts allow-same-origin");
  return frame;
};

export { createPhotoUploadFrame };
