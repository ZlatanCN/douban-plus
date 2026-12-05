import { useEffect, useState } from "preact/hooks";

const useDrawerIntro = (doc: Document, intro: boolean): boolean => {
  const [introPending, setIntroPending] = useState(intro);
  useEffect(() => {
    if (!introPending) {
      return;
    }
    if (
      doc.defaultView?.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      setIntroPending(false);
      return;
    }
    const timer = setTimeout(() => setIntroPending(false), 620);
    return () => clearTimeout(timer);
  }, [doc, introPending]);
  return introPending;
};

export { useDrawerIntro };
