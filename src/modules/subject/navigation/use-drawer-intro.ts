import { useEffect, useState } from "preact/hooks";

const useDrawerIntro = (doc: Document, intro: boolean): boolean => {
  const [introPending, setIntroPending] = useState(
    () =>
      intro &&
      !doc.defaultView?.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
  useEffect(() => {
    if (!introPending) {
      return;
    }
    const timer = setTimeout(() => setIntroPending(false), 620);
    return () => clearTimeout(timer);
  }, [introPending]);
  return introPending;
};

export { useDrawerIntro };
