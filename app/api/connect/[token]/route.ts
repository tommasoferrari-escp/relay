import { connectState } from "@/lib/connect";
import { json, route } from "@/lib/http";
export const GET = route(async (_req: Request, { params }: { params: Promise<{ token: string }> }) => json(await connectState((await params).token)));
