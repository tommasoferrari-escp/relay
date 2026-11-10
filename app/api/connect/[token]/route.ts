import { connectState } from "@/lib/connect";
import { deviceFromRequest } from "@/lib/device";
import { json, route } from "@/lib/http";
export const GET = route(async (req: Request, { params }: { params: Promise<{ token: string }> }) => json(await connectState((await params).token, deviceFromRequest(req))));
