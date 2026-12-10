import { z } from "zod";

const CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const CODE_PATTERN = /^[A-HJ-NP-Z2-9]{4}$/;
const descriptionSchema = z.object({ type: z.enum(["offer", "answer"]), sdp: z.string().min(1) });

export function validateRoomCode(input: string): string {
  const code = input.trim().toUpperCase();
  if (!CODE_PATTERN.test(code)) throw new TypeError("Введите корректный код из четырёх символов");
  return code;
}

function randomRoomCode(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(4)), (value) =>
    CODE_CHARS.charAt(value % CODE_CHARS.length),
  ).join("");
}

function roomUrl(code: string, entry: "/offer" | "/answer" | "" = ""): string {
  const database: unknown = import.meta.env["VITE_FIREBASE_DB_URL"];
  if (typeof database !== "string" || !database.trim())
    throw new TypeError("Для комнат не задан VITE_FIREBASE_DB_URL");
  return `${database.trim().replace(/\/+$/, "")}/rooms/${code}${entry}.json`;
}

async function request(url: string, signal: AbortSignal, options?: RequestInit): Promise<Response> {
  return fetch(url, {
    ...options,
    cache: "no-store",
    signal: AbortSignal.any([signal, AbortSignal.timeout(8_000)]),
  });
}

function checkResponse(response: Response): void {
  if (!response.ok) throw new Error(`Сервис комнат недоступен (HTTP ${response.status})`);
}

export async function publishRoom(
  offer: RTCSessionDescription,
  signal: AbortSignal,
): Promise<string> {
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const code = randomRoomCode();
    const response = await request(roomUrl(code), signal, {
      method: "PUT",
      headers: { "Content-Type": "application/json", "if-match": "null_etag" },
      body: JSON.stringify({ offer }),
    });
    if (response.status === 412) continue;
    checkResponse(response);
    return code;
  }
  throw new Error("Не удалось подобрать свободный код комнаты");
}

async function readDescription(
  code: string,
  type: "offer" | "answer",
  signal: AbortSignal,
): Promise<RTCSessionDescriptionInit | null> {
  const response = await request(roomUrl(code, `/${type}`), signal);
  checkResponse(response);
  const payload: unknown = await response.json();
  if (payload === null) return null;
  const description = descriptionSchema.safeParse(payload);
  if (!description.success || description.data.type !== type)
    throw new TypeError("Сервис комнат вернул некорректное описание подключения");
  return description.data;
}

export async function readRoomOffer(
  code: string,
  signal: AbortSignal,
): Promise<RTCSessionDescriptionInit> {
  const offer = await readDescription(code, "offer", signal);
  if (offer === null) throw new Error("Комната не найдена");
  return offer;
}

export async function writeRoomAnswer(
  code: string,
  answer: RTCSessionDescription,
  signal: AbortSignal,
): Promise<void> {
  const response = await request(roomUrl(code, "/answer"), signal, {
    method: "PUT",
    headers: { "Content-Type": "application/json", "if-match": "null_etag" },
    body: JSON.stringify(answer),
  });
  if (response.status === 412) throw new Error("К комнате уже подключился другой игрок");
  checkResponse(response);
}

export async function waitRoomAnswer(
  code: string,
  cancellation: AbortSignal,
): Promise<RTCSessionDescriptionInit> {
  const timeout = AbortSignal.timeout(30_000);
  const signal = AbortSignal.any([cancellation, timeout]);
  try {
    while (true) {
      const answer = await readDescription(code, "answer", signal);
      if (answer !== null) return answer;
      await new Promise<void>((resolve, reject) => {
        const onAbort = () => {
          window.clearTimeout(timer);
          reject(signal.reason);
        };
        const timer = window.setTimeout(() => {
          signal.removeEventListener("abort", onAbort);
          resolve();
        }, 1_000);
        if (signal.aborted) onAbort();
        else signal.addEventListener("abort", onAbort, { once: true });
      });
    }
  } catch (error) {
    if (timeout.aborted) throw new Error("Превышено время ожидания ответа");
    throw error;
  }
}

export async function removeRoom(code: string): Promise<void> {
  const response = await request(roomUrl(code), AbortSignal.timeout(5_000), { method: "DELETE" });
  checkResponse(response);
}
