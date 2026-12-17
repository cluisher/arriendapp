// Cliente SMTP para Cloudflare Pages Functions usando cloudflare:sockets (TCP nativo + STARTTLS)
import { connect } from "cloudflare:sockets";

function utf8ToBase64(s: string): string {
  const bytes = new TextEncoder().encode(s);
  let binary = "";
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return btoa(binary);
}

function chunkBase64(b64: string, size = 76): string {
  const lines: string[] = [];
  for (let i = 0; i < b64.length; i += size) lines.push(b64.slice(i, i + size));
  return lines.join("\r\n");
}

function buildMimeMessage(
  from: string, to: string, subject: string, html: string
): string {
  const boundary = "----=_Part_" + crypto.randomUUID().replace(/-/g, "");
  const CRLF = "\r\n";
  const p: string[] = [];
  p.push("MIME-Version: 1.0", `From: ${from}`, `To: ${to}`, `Subject: =?UTF-8?B?${utf8ToBase64(subject)}?=`);
  p.push(`Content-Type: text/html; charset=UTF-8`, "Content-Transfer-Encoding: base64", "");
  p.push(chunkBase64(utf8ToBase64(html)), "");
  return p.join(CRLF);
}

async function readSmtp(reader: ReadableStreamDefaultReader<Uint8Array>): Promise<string> {
  const decoder = new TextDecoder();
  let buffer = "";
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split("\r\n");
    const complete = lines.slice(0, -1);
    if (complete.length > 0 && complete[complete.length - 1].length >= 4 && complete[complete.length - 1][3] === " ") {
      return complete.join("\r\n");
    }
  }
  return buffer;
}

export async function enviarCorreoSMTP(
  host: string, port: number, user: string, password: string,
  fromDisplay: string, to: string, subject: string, html: string
): Promise<{ ok: boolean; error?: string }> {
  const socket = connect({ hostname: host, port }, { secureTransport: "starttls", allowHalfOpen: false });
  try {
    let writer = socket.writable.getWriter() as WritableStreamDefaultWriter<Uint8Array>;
    let reader = socket.readable.getReader() as ReadableStreamDefaultReader<Uint8Array>;
    const enc = new TextEncoder();
    const send = (cmd: string) => writer.write(enc.encode(cmd + "\r\n"));

    let resp = await readSmtp(reader);
    if (!resp.startsWith("220")) throw new Error("Greeting: " + resp);

    await send("EHLO arriendapp.pages.dev");
    resp = await readSmtp(reader);
    if (!resp.startsWith("250")) throw new Error("EHLO: " + resp);

    await send("STARTTLS");
    resp = await readSmtp(reader);
    if (!resp.startsWith("220")) throw new Error("STARTTLS: " + resp);

    writer.releaseLock();
    reader.releaseLock();
    const tls = socket.startTls();
    writer = tls.writable.getWriter() as WritableStreamDefaultWriter<Uint8Array>;
    reader = tls.readable.getReader() as ReadableStreamDefaultReader<Uint8Array>;

    await send("EHLO arriendapp.pages.dev");
    resp = await readSmtp(reader);
    if (!resp.startsWith("250")) throw new Error("EHLO TLS: " + resp);

    await send("AUTH LOGIN");
    resp = await readSmtp(reader);
    if (!resp.startsWith("334")) throw new Error("AUTH: " + resp);
    await send(btoa(user));
    resp = await readSmtp(reader);
    if (!resp.startsWith("334")) throw new Error("USER: " + resp);
    await send(btoa(password));
    resp = await readSmtp(reader);
    if (!resp.startsWith("235")) throw new Error("PASS: " + resp);

    await send(`MAIL FROM:<${user}>`);
    resp = await readSmtp(reader);
    if (!resp.startsWith("250")) throw new Error("MAIL FROM: " + resp);

    await send(`RCPT TO:<${to}>`);
    resp = await readSmtp(reader);
    if (!resp.startsWith("250")) throw new Error("RCPT TO: " + resp);

    await send("DATA");
    resp = await readSmtp(reader);
    if (!resp.startsWith("354")) throw new Error("DATA: " + resp);

    const mime = buildMimeMessage(fromDisplay || user, to, subject, html);
    await writer.write(enc.encode(mime));
    await send(".");
    resp = await readSmtp(reader);
    if (!resp.startsWith("250")) throw new Error("MSG: " + resp);

    await send("QUIT");
    await readSmtp(reader);
    return { ok: true };
  } catch (e) {
    const error = e instanceof Error ? e.message : String(e);
    console.error("SMTP error (Cloudflare):", error);
    return { ok: false, error };
  } finally {
    socket.close();
  }
}
