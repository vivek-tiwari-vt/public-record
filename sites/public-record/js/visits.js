/**
 * Counts visits with Vercel Web Analytics, on the published site only.
 *
 * A link to an answer holds an address after the # sign, so only the page itself is sent.
 */
export const pageOnly = event => ({ ...event, url: event.url.split(/[?#]/)[0] });

if (globalThis.location?.hostname.endsWith(".vercel.app")) {
  window.va = window.va ?? function () { (window.vaq = window.vaq ?? []).push(arguments); };
  window.va("beforeSend", pageOnly);
  document.head.append(Object.assign(document.createElement("script"), { src: "/_vercel/insights/script.js", defer: true }));
}
