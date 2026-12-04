import { Parol } from "../art/art.tsx";
import { Link } from "../router.tsx";

export function NotFound() {
  return (
    <div className="scene">
      <div className="alt-wrap gut">
        <div className="alt-card">
          <div style={{ width: 90 }}><Parol c1="#FFC83D" c2="#FF4D8D" /></div>
          <h1 className="h-m">This street isn't in the barrio.</h1>
          <p className="lead" style={{ fontSize: 16 }}>The page you followed doesn't exist.</p>
          <Link href="/" className="big-btn">Back to the plaza</Link>
        </div>
      </div>
    </div>
  );
}
