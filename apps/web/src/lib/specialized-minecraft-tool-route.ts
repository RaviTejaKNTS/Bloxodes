import "server-only";
export async function specializedMinecraftToolRoute(namespace: string, slug: string) {
  if (namespace !== "minecraft") return null;
  const adapter = await import("@/components/games/specialized/minecraft/MinecraftTool");
  const props = { params: Promise.resolve({ tool: slug }) };
  return { render: () => adapter.default(props), metadata: () => adapter.generateMetadata(props) };
}
