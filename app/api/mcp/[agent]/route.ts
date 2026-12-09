import { mcpGet, mcpPost } from "../_post";

/** One agent's own address. Only that agent's token works here. */
export const POST = async (req: Request, { params }: { params: Promise<{ agent: string }> }): Promise<Response> => mcpPost(req, (await params).agent);
export const GET = mcpGet;
