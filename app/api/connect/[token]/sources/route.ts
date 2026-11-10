import { addSource } from "@/lib/connect";
import { body, json, route } from "@/lib/http";
export const POST = route(async (req: Request, { params }: { params: Promise<{ token: string }> }) => json(await addSource((await params).token, await body(req, 4_200_000)), 201));
