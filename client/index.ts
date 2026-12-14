import { registerRootComponent } from "expo";
import App from "./App";
import { initAnalytics } from "./src/lib/analytics";

initAnalytics();

registerRootComponent(App);
