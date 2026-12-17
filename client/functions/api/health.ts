export const onRequestGet: PagesFunction = async () => {
  return new Response(JSON.stringify({
    status: "healthy",
    platform: "Cloudflare Pages Edge Functions",
    timestamp: new Date().toISOString()
  }), {
    status: 200,
    headers: { "Content-Type": "application/json" }
  });
};
