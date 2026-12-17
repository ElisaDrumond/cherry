import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./app/App";
import appIcon from "../../../docs/brand/app-icon.svg";
import "./shared/styles/styles.css";

const favicon = document.createElement("link");
favicon.rel = "icon";
favicon.type = "image/svg+xml";
favicon.href = appIcon;
document.head.append(favicon);

const root = document.getElementById("root");
if (!root) throw new Error("Application root element is missing.");

createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
