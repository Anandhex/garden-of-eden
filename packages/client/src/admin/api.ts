import type {
  AdminCard,
  AdminCauseTree,
  AdminClock,
  AdminCrowd,
  AdminEvent,
  AdminEventQuery,
  AdminEventsPage,
  AdminGossip,
  AdminHealth,
  AdminSeeds,
  AdminKnowers,
  AdminOverview,
  AdminNewsChain,
  AdminPinned,
  AdminRoads,
  AdminPlayerView,
  AdminSearchResult,
  AdminSteering,
  AdminTuning,
  AdminCatalog,
  AdminDefRequest,
  AdminDefResponse,
  AdminTuneRequest,
  AdminTuneResponse,
  AdminSteerRequest,
  AdminSteerResponse,
  AdminTimeRequest,
  AdminTimeResponse,
} from "@garden-of-eden/shared";

/** The admin page's calls (N17). Everything is a GET except the time controls and steering. */

async function get<T>(path: string): Promise<T> {
  const res = await fetch(`/api/admin/${path}`, { cache: "no-store" });
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(body.error ?? `${res.status} ${res.statusText}`);
  }
  return (await res.json()) as T;
}

const params = (o: Record<string, string | number | undefined>): string => {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(o)) if (v !== undefined && v !== "") q.set(k, String(v));
  const s = q.toString();
  return s ? `?${s}` : "";
};

export const api = {
  clock: () => get<AdminClock>("clock"),
  overview: () => get<AdminOverview>("overview"),
  health: () => get<AdminHealth>("health"),
  /** N104 A7: seeds side by side. */
  seeds: () => get<AdminSeeds>("seeds"),
  events: (q: AdminEventQuery = {}) => get<AdminEventsPage>(`events${params({ ...q })}`),
  event: (ref: string) => get<AdminEvent>(`event${params({ ref })}`),
  search: (q: string, o: { kind?: string; site?: string } = {}) => get<AdminSearchResult>(`search${params({ q, ...o })}`),
  card: (ref: string) => get<AdminCard>(`card${params({ ref })}`),
  pinned: (refs: string[]) => get<AdminPinned>(`pinned${params({ refs: refs.join(",") })}`),
  player: () => get<AdminPlayerView>("player"),
  roads: () => get<AdminRoads>("roads"),
  gossip: () => get<AdminGossip>("gossip"),
  knowers: (ref: string) => get<AdminKnowers>(`knowers${params({ ref })}`),
  chain: (news: string, site: string) => get<AdminNewsChain>(`chain${params({ news, site })}`),
  crowd: (site: string) => get<AdminCrowd>(`crowd${params({ site })}`),
  steering: () => get<AdminSteering>("steering"),
  /** N95 step 2: every knob (and, with a key, its history). */
  tuning: (key?: string) => get<AdminTuning>(`tuning${params(key ? { key } : {})}`),
  async tune(req: AdminTuneRequest): Promise<AdminTuneResponse> {
    const res = await fetch("/api/admin/tune", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(req) });
    const body = (await res.json().catch(() => ({}))) as AdminTuneResponse & { error?: string };
    return body.error ? { ok: false, message: body.error } : body;
  },
  /** N95 step 4: the world's catalog (with a type, its kinds; with a type and id, that kind and its history). */
  catalog: (type?: string, id?: string) => get<AdminCatalog>(`catalog${params({ ...(type ? { type } : {}), ...(id ? { id } : {}) })}`),
  async def(req: AdminDefRequest): Promise<AdminDefResponse> {
    const res = await fetch("/api/admin/def", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(req) });
    const body = (await res.json().catch(() => ({}))) as AdminDefResponse & { error?: string };
    return body.error ? { ok: false, message: body.error } : body;
  },
  /** N92: the chronicle with its filters (A1), the followed feed (A8), an event's cause tree (A4). */
  chronicle: (f: { kingdom?: string; site?: string; kind?: string; days?: number } = {}) => get<AdminCard>(`chronicle${params(f)}`),
  followed: (refs: string[]) => get<AdminCard>(`followed${params({ refs: refs.join(",") })}`),
  causeTree: (ref: string) => get<AdminCauseTree>(`causetree${params({ ref })}`),
  /** Push an NPC, clear a push, or run the master now (game/steer.ts, game/master.ts). */
  async steer(req: AdminSteerRequest): Promise<AdminSteerResponse> {
    const res = await fetch("/api/admin/steer", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(req) });
    const body = (await res.json().catch(() => ({}))) as AdminSteerResponse & { error?: string };
    return body.error ? { ok: false, message: body.error } : body;
  },
  async time(req: AdminTimeRequest): Promise<AdminTimeResponse> {
    const res = await fetch("/api/admin/time", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(req) });
    return (await res.json()) as AdminTimeResponse;
  },
};
