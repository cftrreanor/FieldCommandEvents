// Shared chrome for the mock-ups: the caption strip, the app header, the payer header, the email header, and the footer.
// Each <section class="screen" data-id data-name data-title data-who> is one state; shoot.js screenshots each one alone.
(function () {
  const LOGO = "../../../../public/logo.png";
  document.querySelectorAll("section.screen").forEach((s) => {
    const cap = document.createElement("div");
    cap.className = "cap";
    cap.innerHTML = `<b>Cancel or get a refund</b> · <b>${s.dataset.id}.</b> ${s.dataset.title}${s.dataset.who ? " · " + s.dataset.who : ""}`;
    s.prepend(cap);
  });
  document.querySelectorAll("[data-appbar]").forEach((el) => {
    el.outerHTML = `<div class="appbar"><img src="${LOGO}" alt="Field Command Events"><span class="r">${el.dataset.appbar || "My events"}</span></div>`;
  });
  document.querySelectorAll("[data-plainbar]").forEach((el) => {
    el.outerHTML = `<div class="plainbar"><img src="${LOGO}" alt=""><span class="n">Field Command Events</span></div>`;
  });
  document.querySelectorAll("[data-foot]").forEach((el) => {
    el.outerHTML = `<div class="foot">Spotted a problem or have an idea? <u>Send feedback</u></div>`;
  });
  document.querySelectorAll("[data-logo]").forEach((el) => {
    el.outerHTML = `<img src="${LOGO}" alt="Field Command Events">`;
  });
  // Email: data-mail="from|to|subject|sent|replyto"
  document.querySelectorAll("[data-mail]").forEach((el) => {
    const [from, to, subject, sent, reply] = el.dataset.mail.split("|");
    el.outerHTML = `<div class="mailhead"><b>Email</b> <span class="mute">sent ${sent}</span><br><b>From:</b> ${from}<br><b>To:</b> <span class="addr">${to}</span>${reply ? `<br><b>Reply-To:</b> <span class="addr">${reply}</span>` : ""}<br><b>Subject:</b> ${subject}</div>`;
  });
  document.querySelectorAll("[data-mailfoot]").forEach((el) => {
    el.outerHTML = `<div class="mailfoot">${el.dataset.mailfoot}<br>Field Command Events · Every detail organized. Every organizer supported.</div>`;
  });
})();
