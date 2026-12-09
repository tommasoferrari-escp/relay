import { startLive } from "@/lib/connect";
import { ensureDevice } from "@/lib/device";
import { route } from "@/lib/http";

/** Opens the provider's own sign-in page as a top-level page: Outlook, a bank, GitHub. Google keeps its own route next to this one. */
export const GET = route(async (req: Request, { params }: { params: Promise<{ provider: string }> }) => {
  const query = new URL(req.url).searchParams;
  const location = await startLive((await params).provider, query.get("token") ?? "", query);
  // Make sure this browser has its device id before it leaves, so the source is tied to it on return.
  return new Response(null, { status: 302, headers: { location, ...ensureDevice(req).setCookie } });
});
