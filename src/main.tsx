import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import App, { preloadCustomerApp } from "./App";
import { startAnalytics } from "./lib/analytics";
import "./theme.css";
import "./styles.css";
import "./public-pages.css";

startAnalytics();

const root = document.getElementById("root")!;
// The pricing and policy pages arrive as finished HTML (src/prerender.tsx).
// It stays on screen until the app can draw the same page.
if (root.querySelector(".customer-shell"))
  await preloadCustomerApp().catch(() => {});

createRoot(root).render(
  <StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </StrictMode>,
);
