import { useEffect, useMemo, useState } from "react";
import LayoutPreview from "./LayoutPreview";
import { loadProfileImage, makeTemplateValues } from "../utils/renderHtmlTemplate";
import type { LayoutTemplate, Template } from "../types";

const SAMPLE_TEXT =
  "<b>Small habits, big change.</b> Wake up ten minutes earlier tomorrow and spend them doing nothing but breathing.";
const DIMS = { width: 1080, height: 1920 };

/** A layout drawn with an account's own name, photo and call to action (Accounts page). */
export default function AccountLayoutPreview({
  layout,
  account,
  text = SAMPLE_TEXT,
  dims = DIMS,
}: {
  layout: LayoutTemplate;
  account: Pick<Template, "profileName" | "profileImage" | "readMoreText">;
  /** Post HTML to show (defaults to a short sample). */
  text?: string;
  dims?: { width: number; height: number };
}) {
  const [image, setImage] = useState("");

  useEffect(() => {
    let cancelled = false;
    setImage("");
    void loadProfileImage(account).then((u) => { if (!cancelled) setImage(u); });
    return () => { cancelled = true; };
  }, [account.profileImage]);

  // Random counts / dates are fixed per layout so the preview doesn't flicker on re-render.
  const base = useMemo(() => makeTemplateValues(layout, account, "", SAMPLE_TEXT), [layout.id]);
  const values = useMemo(() => {
    const fresh = makeTemplateValues(layout, account, image, text);
    return { ...base, text: fresh.text, profileName: fresh.profileName, handle: fresh.handle, readMoreText: fresh.readMoreText, profileImage: image };
  }, [base, layout, account, image, text]);

  return <LayoutPreview html={layout.html} vars={layout.vars} values={values} dims={dims} overVideo={false} />;
}
