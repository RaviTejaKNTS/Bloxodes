import "server-only";

// Import the single-purpose file when a route needs only one of these. Next bundles
// the components behind both dynamic imports into any route that reaches this file.
export { specializedMinecraftToolRoute } from "./specialized-minecraft-tool-route";
export { specializedGtaMapRoute } from "./specialized-gta-map-route";
