// Local scripts use loopback ports. In review containers these requests use Compose DNS.
const services = {5001:"applications",5002:"logistics",5003:"results",5004:"gateway",5005:"verify",5173:"web"};
const send = globalThis.fetch;
globalThis.fetch = (target, options) => {
  if (typeof target === "string" || target instanceof URL) {
    const url = new URL(target);
    if (url.protocol==="http:" && ["127.0.0.1","localhost"].includes(url.hostname) && services[url.port]) {
      url.hostname=services[url.port];
      return send(url,options);
    }
  }
  return send(target,options);
};
