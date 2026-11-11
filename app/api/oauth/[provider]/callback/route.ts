import { finishLive } from "@/lib/connect";
import { deviceFromRequest } from "@/lib/device";
import { route } from "@/lib/http";

export const GET = route(async (req: Request, { params }: { params: Promise<{ provider: string }> }) =>
  Response.redirect(await finishLive((await params).provider, new URL(req.url).searchParams, deviceFromRequest(req)), 302));
