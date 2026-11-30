/* Accounting module: invoice list (S1), invoice detail (S2), record payment (S3),
   issue credit note (S4). Built from specs/ui/ui-spec.md (draft 0.2).
   Session 7: shipment section on S2 (flow with Logistics, docs/session7/flow.md).
   Week 8: S2 shows discounts, promotions, packaging units and payments; every screen
   handles "not signed in" (401), "no access" (403) and "login cannot be checked" (503).
   Operations used: listInvoices, getInvoice, recordPayment, createCreditNote, requestShipment. */
(function () {
  "use strict";

  var cfg = Object.assign(
    {
      apiBaseUrl: "http://localhost:8003",
      storefrontOrderUrl: "/storefront/orders/{order_id}",
      accessAllowed: true,
      requestTimeoutMs: 30000,
      sendLoginSession: false,
      loginUrl: "",
    },
    window.ACCOUNTING_CONFIG || {},
  );

  var CURRENCY = "EUR";

  var STATUS_TEXT = { open: "Open", paid: "Paid", refunded: "Refunded" };

  /* Session 7: shipment status from Logistics (invoice.shipment.status). */
  var SHIPMENT_TEXT = {
    awaiting_payment: "Waiting for payment",
    pending: "Pending",
    created: "Created",
    rejected: "Rejected by Logistics",
  };
  var SHIPMENT_HINT = {
    awaiting_payment:
      "The shipment is requested from Logistics as soon as the invoice is paid.",
    pending:
      "The invoice is paid, but Logistics has not confirmed the shipment yet. It is retried automatically.",
    created: "Logistics has created the shipment.",
    rejected:
      "Logistics refused the shipment. Please check the address with the customer or the Logistics team, then send it again.",
  };

  var T = {
    noAccess: "You do not have access to Accounting.",
    serviceDown:
      "The accounting service is not available. Please try again later.",
    invoiceIdInvalid: "Please enter an invoice ID like INV-1042.",
    paymentIdInvalid: "Please enter a payment ID like PAY-5001.",
    amountInvalid: "Please enter an amount like 534.31.",
    returnIdInvalid: "Please enter a return ID like RET-9001.",
    noQuantity: "Please enter a returned quantity for at least one product.",
    noInvoicesAll:
      "No invoices yet. Invoices appear here when the Storefront places orders.",
    noCreditNotes: "No credit notes for this invoice.",
    loadingInvoices: "Loading invoices …",
    loadingInvoice: "Loading invoice …",
    lookingUp: "Looking up …",
    bookingPayment: "Booking payment …",
    issuingCreditNote: "Issuing credit note …",
    paymentConflict:
      "The payment was not booked: this payment ID was already used, or the invoice is no longer open. Please check the payment ID.",
    creditNoteInvalid:
      "The credit note was not issued. Please check the return ID and the quantities.",
    sendingShipment: "Sending to Logistics …",
    shipmentNotPossible:
      "No shipment can be requested for this invoice: it is not paid or has no shipping address.",
    signInNeeded:
      "Please sign in to the ERP first. Accounting uses the same login as every other module.",
    loginCheckDown:
      "Your login cannot be checked right now. Please try again in a moment.",
    noPayments: "No payment booked yet.",
    signIn: "Sign in",
  };

  /* Week 8: answers about the shared login. null if the answer is not about the login. */
  function loginProblem(status) {
    if (status === 401) return T.signInNeeded;
    if (status === 403) return T.noAccess;
    if (status === 503) return T.loginCheckDown;
    return null;
  }

  function loginBox(status) {
    var box = messageBox("error", loginProblem(status));
    if (status === 401 && cfg.loginUrl) {
      box.appendChild(
        h(
          "div",
          null,
          h("a", { href: cfg.loginUrl, class: "btn btn-secondary" }, T.signIn),
        ),
      );
    }
    return box;
  }

  function noInvoicesWithStatus(statusText) {
    return "No invoices with status " + statusText + ".";
  }
  function invoiceNotFound(id) {
    return "Invoice " + id + " not found. Please check the ID.";
  }
  function invoiceRemoved(id) {
    return (
      "Invoice " +
      id +
      " not found. It may have been removed. Please go back to all invoices."
    );
  }
  function paymentWrongAmount(total) {
    return (
      "The payment was not booked. Only the full invoice total of " +
      total +
      " can be booked. Please check the amount."
    );
  }
  function returnConflict(returnId) {
    return (
      "The credit note was not issued: return " +
      returnId +
      " was already credited, or more units would be credited than were invoiced."
    );
  }
  function quantityInvalid(max) {
    return "Enter a whole number from 0 to " + max + ".";
  }

  var app = document.getElementById("accounting-app");
  var live = document.getElementById("accounting-live");

  /* ---------- Helpers ---------- */

  function h(tag, attrs) {
    var el = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        var v = attrs[k];
        if (v === null || v === undefined || v === false) return;
        if (k === "class") el.className = v;
        else if (k.indexOf("on") === 0 && typeof v === "function")
          el.addEventListener(k.slice(2), v);
        else if (v === true) el.setAttribute(k, "");
        else el.setAttribute(k, String(v));
      });
    }
    appendAll(el, Array.prototype.slice.call(arguments, 2));
    return el;
  }

  function appendAll(el, children) {
    children.forEach(function (c) {
      if (c === null || c === undefined || c === false) return;
      if (Array.isArray(c)) appendAll(el, c);
      else
        el.appendChild(
          typeof c === "string" || typeof c === "number"
            ? document.createTextNode(String(c))
            : c,
        );
    });
  }

  var announceTimer = null;
  function announce(text) {
    if (!live) return;
    clearTimeout(announceTimer);
    live.textContent = "";
    announceTimer = setTimeout(function () {
      live.textContent = text;
    }, 50);
  }

  /* Integer cents -> "1,234.50 EUR" (exactly cents / 100, string arithmetic only). */
  function formatAmount(minor, currency) {
    var cur = currency || CURRENCY;
    var n = Number(minor);
    if (!Number.isInteger(n)) return String(minor) + " " + cur;
    var neg = n < 0;
    var abs = Math.abs(n);
    var euros = Math.floor(abs / 100);
    var cents = abs % 100;
    var eurosText = String(euros).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
    return (
      (neg ? "-" : "") +
      eurosText +
      "." +
      (cents < 10 ? "0" : "") +
      cents +
      " " +
      cur
    );
  }

  function formatRate(rate) {
    return String(rate) + " %";
  }

  /* "534.31" or "534,31" or "534" -> 53431; invalid or not > 0 -> null. */
  function parseAmountToMinor(text) {
    var m = /^(\d+)(?:[.,](\d{1,2}))?$/.exec(text.trim());
    if (!m) return null;
    var frac = m[2] || "";
    while (frac.length < 2) frac += "0";
    var minor = Number(m[1]) * 100 + Number(frac);
    if (!Number.isSafeInteger(minor) || minor <= 0) return null;
    return minor;
  }

  function startsWithPrefix(value, prefix) {
    return value.length > prefix.length && value.indexOf(prefix) === 0;
  }

  function orderUrl(orderId) {
    return cfg.storefrontOrderUrl.replace(
      "{order_id}",
      encodeURIComponent(orderId),
    );
  }

  function invoicePath(id) {
    return "#/accounting/invoices/" + encodeURIComponent(id);
  }

  function badge(status) {
    var text = STATUS_TEXT[status] || String(status);
    var cls = STATUS_TEXT[status]
      ? "badge badge-" + status
      : "badge badge-other";
    return h("span", { class: cls }, text);
  }

  function shipmentBadge(status) {
    var known = SHIPMENT_TEXT[status];
    return h(
      "span",
      { class: known ? "badge badge-ship-" + status : "badge badge-other" },
      known || String(status),
    );
  }

  function addressText(a) {
    if (!a) return "";
    return [
      a.recipient_name,
      a.street,
      String(a.postal_code) + " " + a.city,
      a.country,
    ].join(", ");
  }

  function messageBox(type, text) {
    var box = h("div", { class: "msg msg-" + type, tabindex: "-1" });
    if (type === "error")
      appendAll(box, [h("strong", null, "Error:"), " ", text]);
    else if (type === "success")
      appendAll(box, [h("strong", null, "Success:"), " ", text]);
    else appendAll(box, [text]);
    return box;
  }

  function table(columns, rows) {
    /* columns: [{ label, num }]; rows: arrays of cell content */
    var thead = h(
      "thead",
      null,
      h(
        "tr",
        null,
        columns.map(function (c) {
          return h(
            "th",
            { scope: "col", class: c.num ? "num" : null },
            c.label,
          );
        }),
      ),
    );
    var tbody = h(
      "tbody",
      null,
      rows.map(function (cells) {
        return h(
          "tr",
          null,
          cells.map(function (cell, i) {
            return h("td", { class: columns[i].num ? "num" : null }, cell);
          }),
        );
      }),
    );
    return h("div", { class: "table-wrap" }, h("table", null, thead, tbody));
  }

  function linesTable(lines, currency) {
    return table(
      [
        { label: "Product" },
        { label: "Quantity", num: true },
        { label: "Net", num: true },
        { label: "VAT rate", num: true },
        { label: "VAT", num: true },
        { label: "Gross", num: true },
      ],
      (lines || []).map(function (l) {
        return [
          String(l.product_id),
          String(l.quantity),
          formatAmount(l.net_minor, currency),
          formatRate(l.vat_rate_percent),
          formatAmount(l.vat_minor, currency),
          formatAmount(l.gross_minor, currency),
        ];
      }),
    );
  }

  function totalsList(obj, currency) {
    var discount =
      obj.discount_total_minor > 0
        ? [
            h("dt", null, "Discount (already deducted)"),
            h("dd", null, formatAmount(obj.discount_total_minor, currency)),
          ]
        : [];
    return h(
      "dl",
      { class: "totals" },
      discount[0],
      discount[1],
      h("dt", null, "Net"),
      h("dd", null, formatAmount(obj.net_total_minor, currency)),
      h("dt", null, "VAT"),
      h("dd", null, formatAmount(obj.vat_total_minor, currency)),
      h("dt", null, "Gross"),
      h("dd", null, formatAmount(obj.gross_total_minor, currency)),
    );
  }

  /* Week 8: what a line was priced from (packaging unit, unit price, discount, promotion).
     A list, not a table, so the lines table stays the only table of lines. */
  function lineNotes(lines, currency) {
    var notes = (lines || [])
      .filter(function (l) {
        return (
          l.packaging_unit ||
          l.discount_net_minor > 0 ||
          l.discount_gross_minor > 0
        );
      })
      .map(function (l) {
        /* VAT-inclusive orders fill the *_gross_minor pair, net orders the *_net_minor pair. */
        var gross =
          l.unit_price_gross_minor !== null &&
          l.unit_price_gross_minor !== undefined;
        var basis = gross ? " incl. VAT" : " net";
        var price = gross ? l.unit_price_gross_minor : l.unit_price_net_minor;
        var discount = gross ? l.discount_gross_minor : l.discount_net_minor;
        var parts = [];
        if (l.packaging_unit) {
          parts.push(
            "packaging unit " +
              l.packaging_unit +
              ", " +
              formatAmount(price, currency) +
              basis +
              " per unit",
          );
        }
        if (discount > 0) {
          parts.push(
            "discount " +
              formatAmount(discount, currency) +
              (gross ? " incl. VAT" : "") +
              (l.promotion_id ? " (promotion " + l.promotion_id + ")" : ""),
          );
        }
        return h("li", null, String(l.product_id) + ": " + parts.join("; "));
      });
    return notes.length ? h("ul", { class: "line-notes" }, notes) : null;
  }

  function paymentsList(payments, currency) {
    if (!payments || payments.length === 0)
      return messageBox("info", T.noPayments);
    return h(
      "ul",
      { class: "payments" },
      payments.map(function (pm) {
        return h(
          "li",
          null,
          String(pm.payment_id) +
            ": " +
            formatAmount(pm.amount_minor, pm.currency || currency),
        );
      }),
    );
  }

  /* Labelled input: label above, optional hint, input, error text below. */
  function field(opts) {
    var hintId = opts.hint ? opts.id + "-hint" : null;
    var errorId = opts.id + "-error";
    var input = h(
      "input",
      Object.assign(
        {
          id: opts.id,
          name: opts.id,
          type: opts.type || "text",
          autocomplete: "off",
          "aria-describedby": hintId,
        },
        opts.attrs || {},
      ),
    );
    var error = h("p", { id: errorId, class: "field-error", hidden: true });
    var wrap = h(
      "div",
      { class: "field" },
      h("label", { for: opts.id }, opts.label),
      opts.hint ? h("p", { id: hintId, class: "hint" }, opts.hint) : null,
      input,
      error,
    );
    return {
      wrap: wrap,
      input: input,
      setError: function (msg) {
        error.textContent = msg;
        error.hidden = false;
        input.classList.add("has-error");
        input.setAttribute("aria-invalid", "true");
        input.setAttribute(
          "aria-describedby",
          (hintId ? hintId + " " : "") + errorId,
        );
      },
      clearError: function () {
        error.textContent = "";
        error.hidden = true;
        input.classList.remove("has-error");
        input.removeAttribute("aria-invalid");
        if (hintId) input.setAttribute("aria-describedby", hintId);
        else input.removeAttribute("aria-describedby");
      },
    };
  }

  function setBusy(button, busy, busyText, idleText) {
    button.disabled = busy;
    button.textContent = busy ? busyText : idleText;
  }

  /* ---------- API ---------- */

  function api(method, path, body) {
    var ctrl =
      typeof AbortController === "function" ? new AbortController() : null;
    var timer = ctrl
      ? setTimeout(function () {
          ctrl.abort();
        }, cfg.requestTimeoutMs)
      : null;
    var headers = { Accept: "application/json" };
    if (body !== undefined) headers["Content-Type"] = "application/json";
    return fetch(cfg.apiBaseUrl.replace(/\/+$/, "") + path, {
      method: method,
      headers: headers,
      /* Week 8: on the shared system the browser sends the shared login cookie along. */
      credentials: cfg.sendLoginSession ? "include" : "same-origin",
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal: ctrl ? ctrl.signal : undefined,
    })
      .then(function (res) {
        return res
          .json()
          .catch(function () {
            return null;
          })
          .then(function (data) {
            return { status: res.status, ok: res.ok, data: data };
          });
      })
      .catch(function () {
        return { status: 0, ok: false, data: null };
      })
      .then(function (result) {
        if (timer) clearTimeout(timer);
        return result;
      });
  }

  function listInvoices(status) {
    return api(
      "GET",
      "/invoices" +
        (status ? "?payment_status=" + encodeURIComponent(status) : ""),
    );
  }
  function getInvoice(id) {
    return api("GET", "/invoices/" + encodeURIComponent(id));
  }
  function recordPayment(id, body) {
    return api(
      "POST",
      "/invoices/" + encodeURIComponent(id) + "/payments",
      body,
    );
  }
  function requestShipment(id) {
    return api("POST", "/invoices/" + encodeURIComponent(id) + "/shipment");
  }
  function createCreditNote(id, body) {
    return api(
      "POST",
      "/invoices/" + encodeURIComponent(id) + "/credit-notes",
      body,
    );
  }

  /* ---------- Routing ---------- */

  var viewId = 0; /* increases with every screen; late answers for old screens are ignored */
  var prefetched =
    null; /* invoice fetched by the S1 "Open" lookup, reused by S2 */

  function route() {
    var hash = location.hash;
    var m = /^#\/accounting\/invoices\/([^/]+)\/?$/.exec(hash);
    if (m) {
      var id;
      try {
        id = decodeURIComponent(m[1]);
      } catch (e) {
        id = m[1];
      }
      renderDetail(id);
      return;
    }
    if (hash !== "#/accounting" && hash !== "#/accounting/") {
      history.replaceState(null, "", "#/accounting");
    }
    renderList();
  }

  /* ---------- S1: Invoice list ---------- */

  function renderList() {
    var view = ++viewId;
    prefetched = null;
    app.replaceChildren();

    var h1 = h("h1", { tabindex: "-1" }, "Invoices");

    /* Open an invoice */
    var lookupMsg = h("div");
    var idField = field({
      id: "invoice-id",
      label: "Invoice ID",
      hint: "e.g. INV-1042",
    });
    var openBtn = h(
      "button",
      { type: "submit", class: "btn btn-primary" },
      "Open",
    );
    var lookupBusy = false;
    var lookupForm = h(
      "form",
      { class: "inline-form", novalidate: true },
      idField.wrap,
      h("div", { class: "actions" }, openBtn),
    );

    lookupForm.addEventListener("submit", function (e) {
      e.preventDefault();
      if (lookupBusy) return;
      lookupMsg.replaceChildren();
      idField.clearError();
      var id = idField.input.value.trim();
      if (!startsWithPrefix(id, "INV-")) {
        idField.setError(T.invoiceIdInvalid);
        announce(T.invoiceIdInvalid);
        idField.input.focus();
        return;
      }
      lookupBusy = true;
      setBusy(openBtn, true, T.lookingUp, "Open");
      announce(T.lookingUp);
      getInvoice(id).then(function (r) {
        if (view !== viewId) return;
        lookupBusy = false;
        setBusy(openBtn, false, T.lookingUp, "Open");
        if (r.ok && r.data) {
          prefetched = { id: id, invoice: r.data };
          location.hash = invoicePath(id);
          return;
        }
        var msg =
          r.status === 404
            ? invoiceNotFound(id)
            : r.status === 422
              ? T.invoiceIdInvalid
              : loginProblem(r.status) || T.serviceDown;
        var box = loginProblem(r.status)
          ? loginBox(r.status)
          : messageBox("error", msg);
        lookupMsg.replaceChildren(box);
        announce("Error: " + msg);
        box.focus();
      });
    });

    /* Invoice list */
    var listHeading = h("h2", { tabindex: "-1" }, "Invoice list");
    var select = h(
      "select",
      { id: "payment-status", name: "payment-status" },
      h("option", { value: "" }, "All"),
      h("option", { value: "open" }, "Open"),
      h("option", { value: "paid" }, "Paid"),
      h("option", { value: "refunded" }, "Refunded"),
    );
    var listArea = h("div", { class: "section-body" });
    var listReq = 0;

    function loadList(fromRetry) {
      var req = ++listReq;
      var selectHadFocus = document.activeElement === select;
      select.disabled = true;
      listArea.replaceChildren(h("p", { class: "loading" }, T.loadingInvoices));
      announce(T.loadingInvoices);
      var status = select.value;
      var statusText = select.options[select.selectedIndex].textContent;

      listInvoices(status).then(function (r) {
        if (view !== viewId || req !== listReq) return;
        select.disabled = false;
        if (
          selectHadFocus &&
          (document.activeElement === document.body || !document.activeElement)
        ) {
          select.focus();
        }

        if (loginProblem(r.status)) {
          var loginMsg = loginBox(r.status);
          listArea.replaceChildren(loginMsg);
          announce("Error: " + loginProblem(r.status));
          if (fromRetry) loginMsg.focus();
          return;
        }
        if (!r.ok || !r.data || !Array.isArray(r.data.invoices)) {
          var retry = h(
            "button",
            { type: "button", class: "btn btn-secondary" },
            "Try again",
          );
          retry.addEventListener("click", function () {
            listHeading.focus();
            loadList(true);
          });
          var box = messageBox("error", T.serviceDown);
          box.appendChild(h("div", null, retry));
          listArea.replaceChildren(box);
          announce("Error: " + T.serviceDown);
          if (fromRetry) box.focus();
          return;
        }

        var invoices = r.data.invoices;
        if (invoices.length === 0) {
          var emptyText = status
            ? noInvoicesWithStatus(statusText)
            : T.noInvoicesAll;
          listArea.replaceChildren(messageBox("info", emptyText));
          announce(emptyText);
          return;
        }

        listArea.replaceChildren(
          table(
            [
              { label: "Invoice" },
              { label: "Order" },
              { label: "Total", num: true },
              { label: "Status" },
            ],
            invoices.map(function (inv) {
              return [
                h(
                  "a",
                  { href: invoicePath(inv.invoice_id) },
                  String(inv.invoice_id),
                ),
                String(inv.order_id),
                formatAmount(inv.gross_total_minor, inv.currency),
                badge(inv.payment_status),
              ];
            }),
          ),
        );
        announce(
          invoices.length +
            (invoices.length === 1 ? " invoice loaded." : " invoices loaded."),
        );
      });
    }

    select.addEventListener("change", function () {
      loadList(false);
    });

    app.append(
      h1,
      h(
        "section",
        { class: "section" },
        h("h2", null, "Open an invoice"),
        lookupMsg,
        lookupForm,
      ),
      h(
        "section",
        { class: "section" },
        listHeading,
        h(
          "div",
          { class: "field block" },
          h("label", { for: "payment-status" }, "Payment status"),
          select,
        ),
        listArea,
      ),
    );

    h1.focus();
    loadList(false);
  }

  /* ---------- S2: Invoice detail ---------- */

  function renderDetail(id) {
    var view = ++viewId;
    app.replaceChildren();

    var back = h(
      "a",
      { href: "#/accounting", class: "back-link" },
      "Back to all invoices",
    );
    var body = h("div");
    app.append(back, body);

    if (prefetched && prefetched.id === id) {
      var inv = prefetched.invoice;
      prefetched = null;
      buildDetail(view, body, id, inv);
      return;
    }
    prefetched = null;

    body.append(h("p", { class: "loading" }, T.loadingInvoice));
    announce(T.loadingInvoice);

    getInvoice(id).then(function (r) {
      if (view !== viewId) return;
      body.replaceChildren();
      if (!r.ok || !r.data) {
        var msg =
          r.status === 404
            ? invoiceNotFound(id)
            : r.status === 422
              ? T.invoiceIdInvalid
              : loginProblem(r.status) || T.serviceDown;
        var box = loginProblem(r.status)
          ? loginBox(r.status)
          : messageBox("error", msg);
        body.append(box);
        announce("Error: " + msg);
        box.focus();
        return;
      }
      buildDetail(view, body, id, r.data);
    });
  }

  function buildDetail(view, body, routeId, initialInvoice) {
    var invoice = initialInvoice;
    var invoiceId = invoice.invoice_id || routeId;

    /* Heading, badge, order link */
    var h1 = h("h1", { tabindex: "-1" }, "Invoice " + invoiceId);
    var badgeHolder = h("span");
    var orderLink = h(
      "a",
      { href: orderUrl(invoice.order_id) },
      String(invoice.order_id),
    );

    /* Totals */
    var totalsHolder = h("div");

    /* S3 result place, button, form */
    var payResult = h("div");
    var payBtn = h(
      "button",
      {
        type: "button",
        class: "btn btn-primary",
        "aria-expanded": "false",
        "aria-controls": "payment-form",
      },
      "Record payment",
    );
    var payBtnWrap = h("div", { class: "block" }, payBtn);
    var pay = buildPaymentForm();

    /* Lines */
    var linesHolder = h("div", { class: "block" });

    /* S4 result place, button, form */
    var cnResult = h("div");
    var cnBtn = h(
      "button",
      {
        type: "button",
        class: "btn btn-secondary",
        "aria-expanded": "false",
        "aria-controls": "credit-note-form",
      },
      "Credit a return",
    );
    var cnBtnWrap = h("div", { class: "block" }, cnBtn);
    var cn = buildCreditNoteForm();

    /* Credit notes */
    var creditNotesHolder = h("div");

    /* Week 8: line notes (discounts, packaging units) and payments */
    var lineNotesHolder = h("div");
    var paymentsHolder = h("div");

    /* Session 7: shipment (only for orders with a shipping address) */
    var shipmentSection = h("section", { class: "section", hidden: true });
    var shipmentHolder = h("div");
    var shipmentResult = h("div");
    var shipBtn = h(
      "button",
      { type: "button", class: "btn btn-secondary" },
      "Send to Logistics again",
    );
    var shipBtnWrap = h("div", { class: "block" }, shipBtn);
    shipmentSection.append(
      h("h2", null, "Shipment"),
      shipmentResult,
      shipmentHolder,
      shipBtnWrap,
    );

    body.append(
      h("div", { class: "title-row" }, h1, badgeHolder),
      h("p", null, "Order: ", orderLink),
      h(
        "section",
        { class: "section" },
        h("h2", null, "Totals"),
        totalsHolder,
        payResult,
        payBtnWrap,
        pay.panel,
      ),
      h(
        "section",
        { class: "section" },
        h("h2", null, "Payments"),
        paymentsHolder,
      ),
      h(
        "section",
        { class: "section" },
        h("h2", null, "Lines"),
        linesHolder,
        lineNotesHolder,
        cnResult,
        cnBtnWrap,
        cn.panel,
      ),
      h(
        "section",
        { class: "section" },
        h("h2", null, "Credit notes"),
        creditNotesHolder,
      ),
      shipmentSection,
    );

    function update(inv) {
      invoice = inv;
      var currency = inv.currency || CURRENCY;
      badgeHolder.replaceChildren(badge(inv.payment_status));
      orderLink.setAttribute("href", orderUrl(inv.order_id));
      orderLink.textContent = String(inv.order_id);
      totalsHolder.replaceChildren(totalsList(inv, currency));
      pay.setTotal(formatAmount(inv.gross_total_minor, currency));

      var isOpen = inv.payment_status === "open";
      payBtnWrap.hidden = !isOpen;
      if (!isOpen && pay.isOpen()) pay.close(false);

      linesHolder.replaceChildren(linesTable(inv.lines, currency));
      var notesList = lineNotes(inv.lines, currency);
      lineNotesHolder.replaceChildren.apply(
        lineNotesHolder,
        notesList ? [notesList] : [],
      );
      paymentsHolder.replaceChildren(paymentsList(inv.payments, currency));

      updateShipment(inv);

      var notes = inv.credit_notes || [];
      if (notes.length === 0) {
        creditNotesHolder.replaceChildren(messageBox("info", T.noCreditNotes));
      } else {
        creditNotesHolder.replaceChildren(
          table(
            [
              { label: "Credit note" },
              { label: "Return" },
              { label: "Amount", num: true },
            ],
            notes.map(function (n) {
              return [
                String(n.credit_note_id),
                String(n.return_id),
                formatAmount(n.gross_total_minor, currency),
              ];
            }),
          ),
        );
      }
    }

    function updateShipment(inv) {
      var sh = inv.shipment;
      if (!sh || sh.status === "not_required") {
        shipmentSection.hidden = true;
        return;
      }
      shipmentSection.hidden = false;
      var rows = [
        h("dt", null, "Status"),
        h("dd", null, shipmentBadge(sh.status)),
        h("dt", null, "Shipment ID"),
        h("dd", null, sh.shipment_id ? String(sh.shipment_id) : "–"),
        h("dt", null, "Method"),
        h("dd", null, String(inv.shipping_method || "–")),
        h("dt", null, "Ship to"),
        h("dd", null, addressText(inv.shipping_address)),
      ];
      if (sh.last_error && sh.status !== "created") {
        rows.push(
          h("dt", null, "Last problem"),
          h("dd", null, String(sh.last_error)),
        );
      }
      shipmentHolder.replaceChildren(
        h("p", { class: "hint" }, SHIPMENT_HINT[sh.status] || ""),
        h("dl", { class: "facts" }, rows),
      );
      shipBtnWrap.hidden = !(
        inv.payment_status === "paid" &&
        (sh.status === "pending" || sh.status === "rejected")
      );
    }

    shipBtn.addEventListener("click", function () {
      if (shipBtn.disabled) return;
      setBusy(shipBtn, true, T.sendingShipment, "Send to Logistics again");
      announce(T.sendingShipment);
      requestShipment(invoiceId).then(function (r) {
        if (view !== viewId) return;
        setBusy(shipBtn, false, T.sendingShipment, "Send to Logistics again");
        var box;
        if (r.ok && r.data) {
          update(r.data);
          var st = r.data.shipment.status;
          box =
            st === "created"
              ? messageBox(
                  "success",
                  "Logistics created shipment " +
                    r.data.shipment.shipment_id +
                    ".",
                )
              : messageBox(
                  "error",
                  "Logistics has not created the shipment yet: " +
                    (r.data.shipment.last_error || SHIPMENT_TEXT[st] || st),
                );
        } else {
          box = messageBox(
            "error",
            r.status === 409
              ? T.shipmentNotPossible
              : r.status === 404
                ? invoiceRemoved(invoiceId)
                : T.serviceDown,
          );
        }
        showResult(shipmentResult, box);
        announce(box.textContent);
        box.focus();
      });
    });

    /* Reload S2 in place (getInvoice). Resolves with the invoice, or null on failure. */
    function reload() {
      return getInvoice(invoiceId).then(function (r) {
        if (view !== viewId) return null;
        if (r.ok && r.data) {
          update(r.data);
          return r.data;
        }
        return null;
      });
    }

    function showResult(place, box, extra) {
      place.replaceChildren(box);
      if (extra) place.appendChild(extra);
    }

    /* ----- S3: Record payment ----- */

    function buildPaymentForm() {
      var msgPlace = h("div");
      var totalHint = h("p", { class: "hint block" });
      var idF = field({
        id: "payment-id",
        label: "Payment ID",
        hint: "e.g. PAY-5001",
      });
      var amountF = field({
        id: "payment-amount",
        label: "Amount received (EUR)",
        hint: "e.g. 534.31",
        attrs: { inputmode: "decimal" },
      });
      var bookBtn = h(
        "button",
        { type: "submit", class: "btn btn-primary" },
        "Book payment",
      );
      var cancelBtn = h(
        "button",
        { type: "button", class: "btn btn-secondary" },
        "Cancel",
      );
      var form = h(
        "form",
        { novalidate: true },
        totalHint,
        idF.wrap,
        amountF.wrap,
        h("div", { class: "actions" }, bookBtn, cancelBtn),
      );
      var panel = h(
        "div",
        { id: "payment-form", class: "panel", hidden: true },
        msgPlace,
        form,
      );
      var busy = false;

      function reset() {
        msgPlace.replaceChildren();
        idF.clearError();
        amountF.clearError();
        form.reset();
      }

      function open() {
        if (cn.isOpen()) cn.close(false);
        payResult.replaceChildren();
        panel.hidden = false;
        payBtn.setAttribute("aria-expanded", "true");
        idF.input.focus();
      }

      function close(focusOpener) {
        reset();
        panel.hidden = true;
        payBtn.setAttribute("aria-expanded", "false");
        if (focusOpener) payBtn.focus();
      }

      function showFormError(msg) {
        var box = messageBox("error", msg);
        msgPlace.replaceChildren(box);
        announce("Error: " + msg);
        box.focus();
      }

      cancelBtn.addEventListener("click", function () {
        close(true);
      });

      form.addEventListener("submit", function (e) {
        e.preventDefault();
        if (busy) return;
        msgPlace.replaceChildren();
        idF.clearError();
        amountF.clearError();

        var paymentId = idF.input.value.trim();
        var amountMinor = parseAmountToMinor(amountF.input.value);
        var firstInvalid = null;
        var messages = [];
        if (!startsWithPrefix(paymentId, "PAY-")) {
          idF.setError(T.paymentIdInvalid);
          messages.push(T.paymentIdInvalid);
          firstInvalid = firstInvalid || idF.input;
        }
        if (amountMinor === null) {
          amountF.setError(T.amountInvalid);
          messages.push(T.amountInvalid);
          firstInvalid = firstInvalid || amountF.input;
        }
        if (firstInvalid) {
          announce(messages.join(" "));
          firstInvalid.focus();
          return;
        }

        busy = true;
        setBusy(bookBtn, true, T.bookingPayment, "Book payment");
        announce(T.bookingPayment);

        var currency = invoice.currency || CURRENCY;
        var totalText = formatAmount(invoice.gross_total_minor, currency);

        recordPayment(invoiceId, {
          payment_id: paymentId,
          amount_minor: amountMinor,
          currency: CURRENCY,
        }).then(function (r) {
          if (view !== viewId) return;
          busy = false;
          setBusy(bookBtn, false, T.bookingPayment, "Book payment");

          if (r.ok) {
            var text =
              "Payment " +
              paymentId +
              " booked. Invoice " +
              invoiceId +
              " is now paid.";
            var box = messageBox("success", text);
            close(false);
            showResult(payResult, box);
            return reload().then(function (inv) {
              if (view !== viewId) return;
              if (!inv)
                payResult.appendChild(messageBox("error", T.serviceDown));
              announce(inv ? text : text + " Error: " + T.serviceDown);
              box.focus();
            });
          }

          if (r.status === 409) {
            return reload().then(function (inv) {
              if (view !== viewId) return;
              if (inv && inv.payment_status !== "open") {
                close(false);
                var box409 = messageBox("error", T.paymentConflict);
                showResult(payResult, box409);
                announce("Error: " + T.paymentConflict);
                box409.focus();
              } else {
                showFormError(T.paymentConflict);
              }
            });
          }

          var msg =
            r.status === 404
              ? invoiceRemoved(invoiceId)
              : r.status === 422
                ? paymentWrongAmount(totalText)
                : T.serviceDown;
          showFormError(msg);
        });
      });

      return {
        panel: panel,
        open: open,
        close: close,
        isOpen: function () {
          return !panel.hidden;
        },
        setTotal: function (text) {
          totalHint.textContent = "Invoice total: " + text;
        },
      };
    }

    payBtn.addEventListener("click", function () {
      if (pay.isOpen()) {
        pay.panel.querySelector("input").focus();
        return;
      }
      pay.open();
    });

    /* ----- S4: Issue credit note ----- */

    function buildCreditNoteForm() {
      var msgPlace = h("div");
      var returnF = field({
        id: "return-id",
        label: "Return ID",
        hint: "e.g. RET-9001",
      });
      var groupError = h("p", {
        id: "quantity-group-error",
        class: "group-error",
        hidden: true,
      });
      var rowsHolder = h("div");
      var issueBtn = h(
        "button",
        { type: "submit", class: "btn btn-primary" },
        "Issue credit note",
      );
      var cancelBtn = h(
        "button",
        { type: "button", class: "btn btn-secondary" },
        "Cancel",
      );
      var form = h(
        "form",
        { novalidate: true },
        returnF.wrap,
        h(
          "div",
          { class: "qty-group section-body", style: null },
          groupError,
          rowsHolder,
        ),
        h("div", { class: "actions" }, issueBtn, cancelBtn),
      );
      var panel = h(
        "div",
        { id: "credit-note-form", class: "panel", hidden: true },
        msgPlace,
        form,
      );
      var rows = [];
      var busy = false;

      function buildRows() {
        rows = (invoice.lines || []).map(function (line, i) {
          var f = field({
            id: "qty-" + i,
            label: "Quantity returned for " + line.product_id,
            type: "number",
            attrs: {
              min: "0",
              max: String(line.quantity),
              step: "1",
              inputmode: "numeric",
              value: "0",
            },
          });
          var row = h(
            "div",
            { class: "qty-row" },
            h("p", { class: "qty-product" }, String(line.product_id)),
            h("p", null, "Invoiced: " + line.quantity),
            f.wrap,
          );
          return { line: line, field: f, row: row };
        });
        rowsHolder.replaceChildren.apply(
          rowsHolder,
          rows.map(function (r) {
            return r.row;
          }),
        );
      }

      function clearErrors() {
        msgPlace.replaceChildren();
        returnF.clearError();
        groupError.hidden = true;
        groupError.textContent = "";
        rows.forEach(function (r) {
          r.field.clearError();
        });
      }

      function open() {
        if (pay.isOpen()) pay.close(false);
        cnResult.replaceChildren();
        clearErrors();
        form.reset();
        buildRows();
        panel.hidden = false;
        cnBtn.setAttribute("aria-expanded", "true");
        returnF.input.focus();
      }

      function close(focusOpener) {
        clearErrors();
        form.reset();
        rowsHolder.replaceChildren();
        rows = [];
        panel.hidden = true;
        cnBtn.setAttribute("aria-expanded", "false");
        if (focusOpener) cnBtn.focus();
      }

      function showFormError(msg) {
        var box = messageBox("error", msg);
        msgPlace.replaceChildren(box);
        announce("Error: " + msg);
        box.focus();
      }

      cancelBtn.addEventListener("click", function () {
        close(true);
      });

      form.addEventListener("submit", function (e) {
        e.preventDefault();
        if (busy) return;
        clearErrors();

        var returnId = returnF.input.value.trim();
        var firstInvalid = null;
        var messages = [];

        if (!startsWithPrefix(returnId, "RET-")) {
          returnF.setError(T.returnIdInvalid);
          messages.push(T.returnIdInvalid);
          firstInvalid = returnF.input;
        }

        var items = [];
        var rowsValid = true;
        rows.forEach(function (r) {
          var raw = r.field.input.value.trim();
          var max = Number(r.line.quantity);
          var ok = /^\d+$/.test(raw) && Number(raw) <= max;
          if (!ok) {
            var msg = quantityInvalid(r.line.quantity);
            r.field.setError(msg);
            messages.push(msg);
            rowsValid = false;
            firstInvalid = firstInvalid || r.field.input;
            return;
          }
          var q = Number(raw);
          if (q > 0)
            items.push({ product_id: r.line.product_id, quantity_returned: q });
        });

        if (rowsValid && items.length === 0) {
          groupError.textContent = T.noQuantity;
          groupError.hidden = false;
          messages.push(T.noQuantity);
          if (rows.length) {
            var firstQty = rows[0].field.input;
            firstQty.setAttribute("aria-describedby", "quantity-group-error");
            firstInvalid = firstInvalid || firstQty;
          }
        }

        if (messages.length) {
          announce(messages.join(" "));
          if (firstInvalid) firstInvalid.focus();
          return;
        }

        busy = true;
        setBusy(issueBtn, true, T.issuingCreditNote, "Issue credit note");
        announce(T.issuingCreditNote);

        createCreditNote(invoiceId, {
          return_id: returnId,
          order_id: invoice.order_id,
          currency: CURRENCY,
          items: items,
        }).then(function (r) {
          if (view !== viewId) return;
          busy = false;
          setBusy(issueBtn, false, T.issuingCreditNote, "Issue credit note");

          if (r.ok && r.data) {
            var note = r.data;
            var currency = note.currency || invoice.currency || CURRENCY;
            var noteId = note.credit_note_id;
            var noteReturn = note.return_id || returnId;
            var text =
              "Credit note " +
              noteId +
              " issued for return " +
              noteReturn +
              ": " +
              formatAmount(note.gross_total_minor, currency) +
              ".";
            var box = messageBox("success", text);
            var resultPanel = h(
              "div",
              { class: "panel" },
              h("h3", null, "Credit note " + noteId),
              h("p", null, "Return: " + noteReturn),
              linesTable(note.lines, currency),
              totalsList(note, currency),
            );
            close(false);
            showResult(cnResult, box, resultPanel);
            return reload().then(function (inv) {
              if (view !== viewId) return;
              if (!inv)
                cnResult.appendChild(messageBox("error", T.serviceDown));
              announce(inv ? text : text + " Error: " + T.serviceDown);
              box.focus();
            });
          }

          var msg =
            r.status === 404
              ? invoiceRemoved(invoiceId)
              : r.status === 409
                ? returnConflict(returnId)
                : r.status === 422
                  ? T.creditNoteInvalid
                  : T.serviceDown;
          showFormError(msg);
        });
      });

      return {
        panel: panel,
        open: open,
        close: close,
        isOpen: function () {
          return !panel.hidden;
        },
      };
    }

    cnBtn.addEventListener("click", function () {
      if (cn.isOpen()) {
        cn.panel.querySelector("input").focus();
        return;
      }
      cn.open();
    });

    update(invoice);
    h1.focus();
    announce("Invoice " + invoiceId + " loaded.");
  }

  /* ---------- Start ---------- */

  function start() {
    if (!app) return;
    if (!cfg.accessAllowed) {
      app.replaceChildren(h("p", null, T.noAccess));
      return;
    }
    window.addEventListener("hashchange", route);
    route();
  }

  start();
})();
