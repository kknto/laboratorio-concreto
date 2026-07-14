import { useRef, useState, type PointerEvent } from "react";

type Props = {
  disabled?: boolean;
  defaultName?: string;
  onSign: (signerName: string, signatureData: string) => void;
};

export function SignaturePad({ disabled = false, defaultName = "", onSign }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drawingRef = useRef(false);
  const [signerName, setSignerName] = useState(defaultName);

  function point(event: PointerEvent<HTMLCanvasElement>) {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const bounds = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - bounds.left) / bounds.width) * canvas.width,
      y: ((event.clientY - bounds.top) / bounds.height) * canvas.height
    };
  }

  function start(event: PointerEvent<HTMLCanvasElement>) {
    if (disabled) return;
    drawingRef.current = true;
    event.currentTarget.setPointerCapture(event.pointerId);
    const context = canvasRef.current?.getContext("2d");
    const current = point(event);
    context?.beginPath();
    context?.moveTo(current.x, current.y);
  }

  function move(event: PointerEvent<HTMLCanvasElement>) {
    if (!drawingRef.current || disabled) return;
    const context = canvasRef.current?.getContext("2d");
    const current = point(event);
    if (!context) return;
    context.strokeStyle = "#13281f";
    context.lineWidth = 2.5;
    context.lineCap = "round";
    context.lineTo(current.x, current.y);
    context.stroke();
  }

  function stop() {
    drawingRef.current = false;
  }

  function clear() {
    const canvas = canvasRef.current;
    canvas?.getContext("2d")?.clearRect(0, 0, canvas.width, canvas.height);
  }

  return (
    <div className="signature-pad">
      <label>
        Nombre del residente
        <input value={signerName} disabled={disabled} onChange={(event) => setSignerName(event.target.value)} />
      </label>
      <canvas
        ref={canvasRef}
        width={720}
        height={180}
        aria-label="Firma tactil del residente"
        onPointerDown={start}
        onPointerMove={move}
        onPointerUp={stop}
        onPointerCancel={stop}
      />
      <div className="row-actions">
        <button className="icon-button small" type="button" disabled={disabled} onClick={clear}>Limpiar firma</button>
        <button
          className="primary-button small"
          type="button"
          disabled={disabled || !signerName.trim()}
          onClick={() => {
            const signatureData = canvasRef.current?.toDataURL("image/png") ?? "";
            if (signatureData) onSign(signerName.trim(), signatureData);
          }}
        >
          Registrar firma del residente
        </button>
      </div>
    </div>
  );
}
