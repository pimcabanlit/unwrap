import { useCallback, useEffect, useState } from "react";
import { BehindTheScenes } from "./components/BehindTheScenes.tsx";
import { TopBar } from "./components/TopBar.tsx";
import { titleFor } from "./lib/routes.ts";
import { Home } from "./pages/Home.tsx";
import { Interview } from "./pages/Interview.tsx";
import { NotFound } from "./pages/NotFound.tsx";
import { Replay } from "./pages/Replay.tsx";
import { Reveal } from "./pages/Reveal.tsx";
import { Workshop } from "./pages/Workshop.tsx";
import { useNav } from "./router.tsx";

export function App() {
  const { route } = useNav();
  const [infoOpen, setInfoOpen] = useState(false);
  const closeInfo = useCallback(() => setInfoOpen(false), []);

  useEffect(() => {
    document.title = titleFor(route);
    setInfoOpen(false);
    // A gift's link and a giver's workshop page are never indexed (netlify.toml sends X-Robots-Tag too).
    const robots = document.querySelector('meta[name="robots"]') ?? document.head.appendChild(Object.assign(document.createElement("meta"), { name: "robots" }));
    robots.setAttribute("content", route.name === "reveal" || route.name === "workshop" ? "noindex" : "index, follow");
  }, [route.name]);

  let page;
  switch (route.name) {
    case "home": page = <Home />; break;
    case "make": page = <Interview />; break;
    case "workshop": page = <Workshop />; break;
    case "replay": page = <Replay />; break;
    case "reveal": page = <Reveal />; break;
    case "notFound": page = <NotFound />; break;
  }

  return (
    <>
      <a className="skip" href="#main">Skip to the page</a>
      <TopBar infoOpen={infoOpen} onInfo={() => setInfoOpen((o) => !o)} />
      <main id="main" key={route.name}>{page}</main>
      <BehindTheScenes screen={route.name} open={infoOpen} onClose={closeInfo} />
    </>
  );
}
