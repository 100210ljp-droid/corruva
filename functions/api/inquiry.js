// Cloudflare Pages Function: POST /api/inquiry -> Brevo contact + email alert
// Env vars (Pages project > Settings > Environment variables):
//   BREVO_API_KEY = your Brevo API key
//   BREVO_LIST_ID = 7 (Corruva Website Inquiries)
//   BREVO_SENDER_EMAIL = a verified Brevo sender address

const INQUIRY_NOTIFICATION_EMAIL = 'bpf2000@foxmail.com';
const clean = (v, max) => String(v == null ? '' : v).trim().slice(0, max);
const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }
  });
const escapeHtml = (value) => String(value == null ? '' : value)
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;')
  .replace(/'/g, '&#39;');

function normalizeWhatsapp(raw) {
  let v = String(raw || '').trim().replace(/[\s\-().]/g, '');
  if (v.startsWith('00')) v = '+' + v.slice(2);
  if (!/^\+?\d{8,15}$/.test(v)) return '';
  if (v.startsWith('+')) return v;
  if (v.length === 10) return '+1' + v;
  if (v.length === 11 && v.startsWith('1')) return v;
  return v;
}

export async function onRequestPost({ request, env }) {
  let body;
  try { body = await request.json(); }
  catch (e) { return json({ ok: false, error: 'Invalid request.' }, 400); }
  if (body.website) return json({ ok: true });

  const name = clean(body.name, 120);
  const email = clean(body.email, 180);
  const whatsapp = clean(body.whatsapp, 60);
  const source = clean(body.source, 80);
  const message = clean(body.message, 5000);
  if (!name || !email || !whatsapp || !source || !message) {
    return json({ ok: false, error: 'Please complete all required fields.' }, 400);
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return json({ ok: false, error: 'Please enter a valid email address.' }, 400);
  }

  const apiKey = env.BREVO_API_KEY;
  const listId = env.BREVO_LIST_ID;
  const senderEmail = env.BREVO_SENDER_EMAIL;
  if (!apiKey || !listId || !senderEmail) {
    return json({ ok: false, error: 'Inquiry service is not configured.' }, 503);
  }

  const parts = name.split(/\s+/);
  const firstName = parts.shift() || '';
  const lastName = parts.join(' ');
  const wa = normalizeWhatsapp(whatsapp);
  const attributes = {
    FIRSTNAME: firstName,
    LASTNAME: lastName,
    WHATSAPP_TEXT: whatsapp,
    INQUIRY_SOURCE: source,
    MESSAGE: message,
    PAGE_URL: clean(body.pageUrl, 500),
    UTM_SOURCE: clean(body.utmSource, 120),
    UTM_MEDIUM: clean(body.utmMedium, 120),
    UTM_CAMPAIGN: clean(body.utmCampaign, 120),
    INQUIRY_DATE: new Date().toISOString().slice(0, 10)
  };
  if (wa) attributes.WHATSAPP = wa;
  const contactPayload = { email, attributes, listIds: [Number(listId)], emailBlacklisted: false, smsBlacklisted: false, updateEnabled: true };
  const saveContact = () => fetch('https://api.brevo.com/v3/contacts', {
    method: 'POST', headers: { 'api-key': apiKey, 'Content-Type': 'application/json', 'Accept': 'application/json' }, body: JSON.stringify(contactPayload)
  });
  const fields = [
    ['Name', name], ['Email', email], ['WhatsApp', whatsapp], ['Inquiry type', source],
    ['Page URL', clean(body.pageUrl, 500)], ['UTM source', clean(body.utmSource, 120)],
    ['UTM medium', clean(body.utmMedium, 120)], ['UTM campaign', clean(body.utmCampaign, 120)]
  ].filter(([, value]) => value);
  const sendNotification = () => fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: { 'api-key': apiKey, 'Content-Type': 'application/json', 'Accept': 'application/json' },
    body: JSON.stringify({
      sender: { name: 'Corruva Website', email: senderEmail },
      to: [{ email: INQUIRY_NOTIFICATION_EMAIL }],
      replyTo: { email, name },
      subject: `New Corruva inquiry from ${name}`,
      htmlContent: `<h2>New website inquiry</h2><table>${fields.map(([label, value]) => `<tr><td><strong>${escapeHtml(label)}</strong></td><td>${escapeHtml(value)}</td></tr>`).join('')}</table><h3>Message</h3><p>${escapeHtml(message).replace(/\n/g, '<br>')}</p>`
    })
  });

  try {
    let response = await saveContact();
    let text = await response.text();
    if (!response.ok && /WhatsApp/i.test(text) && attributes.WHATSAPP) {
      delete attributes.WHATSAPP;
      response = await saveContact();
      text = await response.text();
    }
    if (!response.ok) {
      console.error('[Brevo] ' + response.status + ' ' + text);
      return json({ ok: false, error: 'Sorry, your inquiry could not be saved. Please email bpf2000@foxmail.com.' }, 502);
    }
    const notification = await sendNotification();
    const notificationText = await notification.text();
    if (!notification.ok) {
      console.error('[Brevo email] ' + notification.status + ' ' + notificationText);
      return json({ ok: false, error: 'Your inquiry was saved, but the email notification could not be sent.' }, 502);
    }
    return json({ ok: true });
  } catch (error) {
    console.error('[Brevo] request failed: ' + error.message);
    return json({ ok: false, error: 'Sorry, your inquiry could not be saved. Please email bpf2000@foxmail.com.' }, 502);
  }
}
