import "@fontsource-variable/inter";
import "@fontsource-variable/jetbrains-mono";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { bootstrap } from "./bootstrap";
import "./theme/tokens.css";

const root = document.getElementById("root");
if (!root) throw new Error("missing #root element");

createRoot(root).render(<StrictMode>{bootstrap()}</StrictMode>);
