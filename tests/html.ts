import { Window } from 'happy-dom';

/** Parses an HTML string into a document without running scripts. */
export function parseHTML(html: string): Document {
  const win = new Window();
  win.document.write(html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, (m) => m.replace(/>[\s\S]*<\/script>$/i, '></script>')));
  return win.document as unknown as Document;
}
