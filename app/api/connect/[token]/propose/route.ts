import { proposeProfiles } from "@/lib/connect";
import { json, route } from "@/lib/http";
export const POST = route(async (_req: Request, { params }: { params: Promise<{ token: string }> }) => json({ profiles: await proposeProfiles((await params).token) }));
