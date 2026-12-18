// /api/biblia con versiones de API.Bible: su plan gratis da 5.000 llamadas al mes. Un capítulo gasta una sola
// llamada (sin pedir antes la lista de Biblias), queda 13 días en la caché de Vercel y, si se acaban las llamadas,
// se lee por YouVersion cuando también la tiene.
import { beforeEach, describe, expect, it, vi } from "vitest";

let GET: (r: Request) => Promise<Response>;
const pedir = (v: string, book = "jhn", chapter = 3) =>
  GET(
    new Request(
      `https://zarzabiblia.com/api/biblia?v=${v}&book=${book}&chapter=${chapter}`,
    ),
  );

const capituloApiBible = {
  data: {
    content: [
      {
        name: "para",
        type: "tag",
        items: [
          { name: "verse", type: "tag", attrs: { number: "16" }, items: [] },
          {
            text: "Porque de tal manera…",
            type: "text",
            attrs: { verseId: "JHN.3.16" },
          },
        ],
      },
    ],
    copyright: "© Lockman",
  },
  meta: { fumsToken: "ficha" },
};

function simular(apiBible: () => Response) {
  const urls: string[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => {
      urls.push(url);
      if (url.startsWith("https://rest.api.bible/")) return apiBible();
      if (url.includes("/bibles?language_ranges")) {
        return Response.json({
          data: url.includes("=es&") ? [{ id: 103, abbreviation: "NBLA" }] : [],
        });
      }
      if (url.includes("/passages/"))
        return Response.json({
          content: '<span class="yv-v" v="16"></span>Por YouVersion',
        });
      return Response.json({ copyright: "Lockman (YouVersion)" });
    }),
  );
  return urls;
}

beforeEach(async () => {
  vi.unstubAllGlobals();
  vi.resetModules();
  process.env.API_BIBLE_KEY = "clave";
  process.env.YVP_APP_KEY = "clave-yv";
  ({ GET } = await import("../../api/biblia"));
});

describe("llamadas a API.Bible", () => {
  it("un capítulo gasta una sola llamada y queda 13 días en la caché", async () => {
    const urls = simular(() => Response.json(capituloApiBible));
    const res = await pedir("nbla");
    expect(res.status).toBe(200);
    expect(
      urls.filter((u) => u.startsWith("https://rest.api.bible/")),
    ).toHaveLength(1);
    expect(urls.some((u) => u.endsWith("/v1/bibles"))).toBe(false);
    expect(res.headers.get("cache-control")).toContain("s-maxage=1123200");
    expect((await res.json()).guardable).toBe(true);
  });

  it("si se acaban las llamadas (429), se lee por YouVersion y no se vuelve a preguntar a API.Bible", async () => {
    const urls = simular(() => new Response("", { status: 429 }));
    const res = await pedir("nbla");
    expect(res.status).toBe(200);
    expect((await res.json()).fums).toBeNull();
    await pedir("nbla", "jhn", 4);
    expect(
      urls.filter((u) => u.startsWith("https://rest.api.bible/")),
    ).toHaveLength(1);
  });

  it("sin llamadas y sin YouVersion, avisa que pruebe más tarde", async () => {
    simular(() => new Response("", { status: 429 }));
    const res = await pedir("ntv");
    expect(res.status).toBe(503);
    expect((await res.json()).error).toContain("Prueba más tarde");
  });

  it("si la lista de API.Bible no llega, la versión no desaparece del selector", async () => {
    simular(() => new Response("", { status: 429 }));
    const res = await GET(
      new Request("https://zarzabiblia.com/api/biblia?versiones=1"),
    );
    const ids = (await res.json()).versions.map((v: { id: string }) => v.id);
    expect(ids).toEqual(expect.arrayContaining(["nbla", "ntv", "niv"]));
  });
});
