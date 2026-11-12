import { domain } from "../../../packages/core/src/index";
import { tauri } from "./adapters/tauri";
export const boot = [domain, tauri];
