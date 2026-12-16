import { retryPublishNetwork, requirePublishResponse } from "./publish-network.mjs";
import { createHash, createHmac } from "node:crypto";

export type R2ClientConfig = {
  endpoint: string;
  accessKeyId: string;
  secretAccessKey: string;
  bucket: string;
};

type PutR2ObjectInput = {
  key: string;
  body: Uint8Array;
  contentType: string;
  cacheControl?: string;
  metadata?: Record<string, string | number>;
};

const encoder = new TextEncoder();

function sha256(value: string | Uint8Array) {
  return createHash("sha256").update(value).digest("hex");
}

function hmac(key: string | Buffer, value: string) {
  return createHmac("sha256", key).update(value).digest();
}

function encodePath(value: string) {
  return value
    .split("/")
    .map((segment) => encodeURIComponent(segment).replace(/[!'()*]/g, (character) => `%${character.charCodeAt(0).toString(16).toUpperCase()}`))
    .join("/");
}

function normalizeEndpoint(value: string) {
  const url = new URL(value);
  url.pathname = url.pathname.replace(/\/+$/, "");
  return url;
}

export function loadR2ClientConfig(
  env: NodeJS.ProcessEnv = process.env
): R2ClientConfig {
  const config = {
    endpoint: env.WIKI_R2_ENDPOINT?.trim() || "",
    accessKeyId: env.WIKI_R2_ACCESS_KEY_ID?.trim() || "",
    secretAccessKey: env.WIKI_R2_SECRET_ACCESS_KEY?.trim() || "",
    bucket: env.WIKI_R2_BUCKET?.trim() || ""
  };
  const envNames = {
    endpoint: "WIKI_R2_ENDPOINT",
    accessKeyId: "WIKI_R2_ACCESS_KEY_ID",
    secretAccessKey: "WIKI_R2_SECRET_ACCESS_KEY",
    bucket: "WIKI_R2_BUCKET"
  };
  const missing = (Object.keys(config) as Array<keyof typeof config>)
    .filter((key) => !config[key]).map((key) => envNames[key]);
  if (missing.length) throw new Error(`Missing R2 configuration: ${missing.join(", ")}`);
  return config;
}

export class R2Client {
  // Keys written (or possibly written before a transport failure) in this apply.
  readonly uploadedKeys = new Set<string>();
  readonly handlesRetries = true;
  constructor(
    private readonly config: R2ClientConfig,
    private readonly fetchImpl: typeof fetch = fetch,
    private readonly now: () => Date = () => new Date(),
    private readonly sleep: (delayMs: number) => Promise<void> = (delayMs) =>
      new Promise((resolve) => setTimeout(resolve, delayMs))
  ) {}

  async putObject(input: PutR2ObjectInput) {
    return this.writeObject(input, false);
  }

  // Own one retry budget for the complete existence check and upload.
  async uploadObject(input: PutR2ObjectInput) {
    return this.writeObject(input, true);
  }

  // Atomic create-only upload: never overwrites an existing key; verifies full SHA-256 on 412.
  async createObjectIfAbsent(input: PutR2ObjectInput) {
    const contentHash = sha256(input.body);
    const headers = {
      "cache-control": input.cacheControl || "public, max-age=31536000, immutable",
      "content-type": input.contentType,
      "if-none-match": "*",
      ...Object.fromEntries(
        Object.entries(input.metadata || {}).map(([key, value]) => [`x-amz-meta-${key.toLowerCase()}`, String(value)])
      ),
      "x-amz-meta-sha256": contentHash
    };
    return retryPublishNetwork(async () => {
      const response = await this.request("PUT", input.key, input.body, headers, [412]);
      if (response.status !== 412) {
        this.uploadedKeys.add(input.key);
        return response;
      }
      const existing = await this.request("HEAD", input.key, new Uint8Array(), {});
      const storedHash = existing.headers.get("x-amz-meta-sha256");
      const actualHash = storedHash || sha256(Buffer.from(await (await this.request("GET", input.key, new Uint8Array(), {})).arrayBuffer()));
      if (actualHash !== contentHash
        || existing.headers.get("content-length") !== String(input.body.byteLength)
        || existing.headers.get("content-type")?.split(";")[0].trim() !== input.contentType) {
        throw new Error(`Existing R2 object ${input.key} does not match expected SHA-256 ${contentHash}.`);
      }
      return existing;
    }, { sleep: this.sleep });
  }

  private async writeObject(input: PutR2ObjectInput, checkBeforeWrite: boolean) {
    const contentHash = sha256(input.body);
    const headers = {
      "cache-control": input.cacheControl || "public, max-age=31536000, immutable",
      "content-type": input.contentType,
      ...Object.fromEntries(
        Object.entries(input.metadata || {}).map(([key, value]) => [`x-amz-meta-${key.toLowerCase()}`, String(value)])
      ),
      "x-amz-meta-sha256": contentHash
    };
    return retryPublishNetwork(async () => {
      if (checkBeforeWrite) {
        const existing = await this.request("HEAD", input.key, new Uint8Array(), {}, [404]);
        if (existing.ok
          && existing.headers.get("x-amz-meta-sha256") === contentHash
          && existing.headers.get("content-length") === String(input.body.byteLength)
          && existing.headers.get("content-type") === input.contentType) return existing;
      }
      // A failed response can still leave the object stored. Check it before retrying PUT.
      checkBeforeWrite = true;
      this.uploadedKeys.add(input.key);
      return this.request("PUT", input.key, input.body, headers);
    }, { sleep: this.sleep });
  }

  async getObject(key: string): Promise<Buffer> {
    // Consume the body within the retry budget so interrupted downloads retry too.
    return retryPublishNetwork(async () => {
      const response = await this.request("GET", key, new Uint8Array(), {});
      return Buffer.from(await response.arrayBuffer());
    }, { sleep: this.sleep });
  }

  async headObject(key: string) {
    return retryPublishNetwork(() => this.request("HEAD", key, new Uint8Array(), {}), { sleep: this.sleep });
  }

  async hasObject(key: string) {
    const response = await retryPublishNetwork(() => this.request("HEAD", key, new Uint8Array(), {}, [404]), { sleep: this.sleep });
    return response.status !== 404;
  }

  private async request(
    method: string,
    key: string,
    body: Uint8Array,
    extraHeaders: Record<string, string>,
    acceptedStatuses: number[] = []
  ) {
    const endpoint = normalizeEndpoint(this.config.endpoint);
    const encodedKey = encodePath(key);
    const canonicalPath = `${endpoint.pathname}/${encodeURIComponent(this.config.bucket)}/${encodedKey}`.replace(/\/+/g, "/");
    const url = new URL(endpoint.toString());
    url.pathname = canonicalPath;

    const payloadHash = sha256(body);
    const timestamp = this.now().toISOString().replace(/[:-]|\.\d{3}/g, "");
    const date = timestamp.slice(0, 8);
    const headers: Record<string, string> = {
      host: url.host,
      "x-amz-content-sha256": payloadHash,
      "x-amz-date": timestamp,
      ...extraHeaders
    };
    const signedHeaderNames = Object.keys(headers).sort();
    const canonicalHeaders = signedHeaderNames.map((name) => `${name}:${headers[name].trim()}\n`).join("");
    const signedHeaders = signedHeaderNames.join(";");
    const canonicalRequest = [method, canonicalPath, "", canonicalHeaders, signedHeaders, payloadHash].join("\n");
    const scope = `${date}/auto/s3/aws4_request`;
    const stringToSign = ["AWS4-HMAC-SHA256", timestamp, scope, sha256(canonicalRequest)].join("\n");
    const dateKey = hmac(`AWS4${this.config.secretAccessKey}`, date);
    const regionKey = hmac(dateKey, "auto");
    const serviceKey = hmac(regionKey, "s3");
    const signingKey = hmac(serviceKey, "aws4_request");
    const signature = createHmac("sha256", signingKey).update(stringToSign).digest("hex");
    headers.authorization = `AWS4-HMAC-SHA256 Credential=${this.config.accessKeyId}/${scope}, SignedHeaders=${signedHeaders}, Signature=${signature}`;

    const response = await this.fetchImpl(url, {
      method,
      headers,
      body: method === "HEAD" || method === "GET" ? undefined : Buffer.from(body),
      signal: AbortSignal.timeout(30_000)
    });
    if (response.ok || acceptedStatuses.includes(response.status)) return response;
    // Do not include an R2 error body, which may echo signed credentials.
    return requirePublishResponse(response, `R2 ${method} ${key}`);
  }
}

export function utf8Bytes(value: string) {
  return encoder.encode(value);
}
