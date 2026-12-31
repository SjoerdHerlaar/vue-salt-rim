import { micromark } from "micromark";

/** Markdown as HTML, without links because those lead out of party mode */
export function toHtml(markdown?: string | null) {
    return micromark(markdown ?? "").replace(/<\/?a\b[^>]*>/g, "");
}
