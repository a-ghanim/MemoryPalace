// A local-only door to Workers AI, so the harness can run from the command line without a key.
// Start it with `npm run harness:ai`. It is never deployed.
export default {
  async fetch(request: Request, env: { AI: Ai }) {
    const { model, ...options } = (await request.json()) as { model: string };
    try {
      return new Response((await env.AI.run(model as any, options as any)) as any);
    } catch (error) {
      return new Response((error as Error).message, { status: 502 });
    }
  },
};
