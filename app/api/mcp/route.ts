import { mcpGet, mcpPost } from "./_post";

/** The shared address. Any live agent token works here; it reaches only its own grant. */
export const POST = (req: Request): Promise<Response> => mcpPost(req);
export const GET = mcpGet;
