import { tr, language } from "./i18n";
import { useEffect, useRef, useState } from "react";
export type Removal = {
  title: string;
  description: string;
  warning?: string;
  paths: string[];
  action: string;
  confirm: () => void;
};
export function ConfirmRemoval({
  request,
  cancel,
}: {
  request: Removal;
  cancel: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [final, setFinal] = useState(false);
  const back = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const el = dialog.current!;
    el.showModal();
    return () => el.close();
  }, []);
  return (
    <dialog
      className="modal removal"
      ref={dialog}
      aria-labelledby="removal-title"
      onCancel={cancel}
      onKeyDown={(e) => e.stopPropagation()}
    >
      <h2 id="removal-title">
        {final
          ? tr(request.warning ? "确认整组删除？" : "再次确认")
          : request.title}
      </h2>
      {request.warning && (
        <p className="whole-warning" role="alert">
          {request.warning}
        </p>
      )}
      <p>{request.description}</p>
      <div className="delete-list">
        {request.paths.map((path) => (
          <div key={path}>{path}</div>
        ))}
      </div>
      <button ref={back} onClick={cancel}>
        {tr("取消")}
      </button>
      {final ? (
        <button
          key="final"
          className="danger"
          onClick={() => {
            cancel();
            request.confirm();
          }}
        >
          {request.action}
        </button>
      ) : (
        <button
          key="review"
          className="danger"
          onClick={() => {
            setFinal(true);
            back.current?.focus();
          }}
        >
          {language() === "en" ? "Continue" : "继续"}
        </button>
      )}
    </dialog>
  );
}
