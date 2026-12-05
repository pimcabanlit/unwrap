import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App.tsx";
import { RouterProvider } from "./router.tsx";
import { armSound } from "./lib/sound.ts";
import "./styles/fonts.css";
import "./styles/app.css";

// Sound is on from the start; the first tap or key press anywhere lets the browser play it.
armSound();

const root = document.getElementById("root");
if (!root) throw new Error("index.html has no #root");
createRoot(root).render(
  <StrictMode>
    <RouterProvider>
      <App />
    </RouterProvider>
  </StrictMode>,
);
