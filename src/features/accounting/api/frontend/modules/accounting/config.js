/* Page settings for the Accounting module (ui-spec §4, §7, §10).
   Change these values here; the pages read them at start. */
window.ACCOUNTING_CONFIG = {
  /* Base address of the Accounting API. */
  apiBaseUrl: "http://localhost:8003",

  /* Storefront order page (open point 3). {order_id} is replaced with the order ID. */
  storefrontOrderUrl: "/storefront/orders/{order_id}",

  /* Whether the user may use Accounting (open point 2). Until the shared shell
     exists, this setting decides. false: the page shows only the no-access text
     and makes no API request. */
  accessAllowed: true,

  /* After this many milliseconds without an answer, the API counts as not available. */
  requestTimeoutMs: 30000,

  /* Week 8, one login. true on the shared system: the browser sends the shared
     Admin & Identity session cookie (erp_access_token) to the API. Needs the API started
     with ACCOUNTING_AUTH_MODE=identity and ACCOUNTING_CORS_ORIGINS set to this page's origin. */
  sendLoginSession: false,

  /* Where "Sign in" leads when the API answers 401 (the shared login page). Empty: no link. */
  loginUrl: "",
};
