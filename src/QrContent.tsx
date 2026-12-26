import { tr } from "./i18n";
import { useState } from "react";
import { Copy } from "lucide-react";
export function QrContent({ text }: { text: string }) {
  const [copy, setCopy] = useState("复制内容");
  return (
    <section className="qr">
      <h3>{tr("二维码内容")}</h3>
      <pre>{text}</pre>
      {text && (
        <button
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(text);
              setCopy("已复制");
            } catch {
              setCopy("请手动复制");
            }
          }}
        >
          <Copy />
          {tr(copy)}
        </button>
      )}
    </section>
  );
}
