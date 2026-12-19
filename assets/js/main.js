document.addEventListener('DOMContentLoaded', function () {
  var toggle = document.querySelector('.menu-toggle');
  var nav = document.querySelector('.nav');
  if (toggle && nav) {
    toggle.addEventListener('click', function () {
      nav.classList.toggle('open');
    });
    nav.querySelectorAll('a').forEach(function (link) {
      link.addEventListener('click', function () { nav.classList.remove('open'); });
    });
  }

  var forms = document.querySelectorAll('[data-quote-form]');
  forms.forEach(function (form) {
    form.addEventListener('submit', async function (e) {
      e.preventDefault();

      var status = form.querySelector('[data-form-status]');
      var button = form.querySelector('button[type="submit"]');
      var originalText = button ? button.textContent : '';

      function setStatus(text, kind) {
        if (!status) return;
        status.textContent = text;
        status.className = 'form-status' + (kind ? ' ' + kind : '');
      }

      // Fill tracking fields at submit time.
      var params = new URLSearchParams(window.location.search);
      var hidden = {
        pageUrl: window.location.href,
        utmSource: params.get('utm_source') || '',
        utmMedium: params.get('utm_medium') || '',
        utmCampaign: params.get('utm_campaign') || ''
      };
      Object.keys(hidden).forEach(function (key) {
        var field = form.querySelector('[name="' + key + '"]');
        if (field) field.value = hidden[key];
      });

      var data = {};
      new FormData(form).forEach(function (value, key) { data[key] = value; });

      if (button) {
        button.disabled = true;
        button.textContent = 'Sending...';
      }
      setStatus('');

      try {
        var response = await fetch('/api/inquiry', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(data)
        });
        var result = await response.json();
        if (response.ok && result.ok) {
          form.reset();
          setStatus('Thank you. Your inquiry has been received — we will reply within one business day.', 'success');
        } else {
          setStatus(result.error || 'Something went wrong. Please try again or email bpf2000@foxmail.com.', 'error');
        }
      } catch (error) {
        setStatus('Unable to submit right now. Please email bpf2000@foxmail.com or contact us on WhatsApp.', 'error');
      } finally {
        if (button) {
          button.disabled = false;
          button.textContent = originalText;
        }
      }
    });
  });

  var year = document.querySelector('[data-year]');
  if (year) year.textContent = new Date().getFullYear();
});
