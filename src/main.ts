import "@fontsource/courier-prime/400.css";
import "@fontsource/courier-prime/700.css";
import "./lib/tokens.css";
import { mount } from "svelte";
import App from "./App.svelte";

export default mount(App, { target: document.getElementById("app")! });
