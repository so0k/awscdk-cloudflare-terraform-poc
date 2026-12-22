import qrcode from 'qrcode-generator';
import { useEffect, useMemo, useRef, useState } from 'react';
import { CHOICES, type Choice } from './choices';
import { joinRoom, roomCode, sendCrossing } from './room';

declare const __LAN_HOST__: string;
const local = ['localhost', '127.0.0.1'].includes(location.hostname);
const origin = local && __LAN_HOST__ ? `http://${__LAN_HOST__}:${location.port}` : location.origin;

export function LiveRoom() {
  const code = useMemo(roomCode, []);
  const url = `${origin}/join.html?room=${code}`;
  const qr = useMemo(() => {
    const q = qrcode(0, 'M');
    q.addData(url);
    q.make();
    const n = q.getModuleCount();
    let d = '';
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) d += `M${x} ${y}h1v1h-1z`;
    return { d, n };
  }, [url]);
  /* Any line, but never the same one twice in a row. */
  const sent = useRef<Choice>(undefined);
  const sendOne = async () => {
    const others = CHOICES.filter((c) => c !== sent.current);
    const choice = sent.current = others[Math.floor(Math.random() * others.length)];
    setFailed((await sendCrossing(code, choice)) === 'failed');
  };
  const [failed, setFailed] = useState(false);
  useEffect(() => joinRoom(code), [code]);

  return (
    <div className="room">
      <a className="qr" href={url} target="_blank" rel="noreferrer" aria-label={`Join room ${code}`}>
        <svg viewBox={`-4 -4 ${qr.n + 8} ${qr.n + 8}`} shapeRendering="crispEdges" aria-hidden="true"><path d={qr.d} fill="#090d0d" /></svg>
      </a>
      <div>
        <p className="code-label">Room <strong>{code}</strong></p>
        <button onClick={sendOne}>Send one</button>
        {failed && <p role="alert">The room is not reachable. Try again in a moment.</p>}
      </div>
    </div>
  );
}
