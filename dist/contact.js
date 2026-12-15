const copyEmail = document.querySelector('[data-copy-email]');
if (copyEmail && typeof navigator.clipboard?.writeText === 'function') {
  const feedback = document.querySelector('[data-copy-feedback]');
  let clearFeedback;
  let copying = false;
  copyEmail.hidden = false;
  copyEmail.addEventListener('click', async () => {
    if (copying) return;
    copying = true;
    clearTimeout(clearFeedback);
    delete copyEmail.dataset.copyState;
    feedback.textContent = '';
    try {
      await navigator.clipboard.writeText(copyEmail.dataset.copyEmail);
      copyEmail.dataset.copyState = 'copied';
      feedback.classList.add('visually-hidden');
      feedback.textContent = 'Email address copied.';
      clearFeedback = setTimeout(() => {
        delete copyEmail.dataset.copyState;
        feedback.textContent = '';
      }, 2800);
    } catch {
      feedback.classList.remove('visually-hidden');
      feedback.textContent = 'Couldn’t copy the address. You can select it above.';
    } finally {
      copying = false;
    }
  });
}

const contactForm = document.querySelector('.contact-form');
if (contactForm) {
  const requiredFields = [...contactForm.querySelectorAll('[required]')];
  const formSubmitUrl = contactForm.dataset.formSubmitUrl;
  const submitButton = contactForm.querySelector('button[type="submit"]');
  const status = contactForm.querySelector('.contact-form-status');
  const statusText = status.querySelector('.contact-status-text');
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const reason = contactForm.elements.namedItem('reason');
  const message = contactForm.elements.namedItem('message');
  const draftKey = 'portfolio-contact-draft';
  const draftFields = [...contactForm.querySelectorAll('.contact-field :is(input, select, textarea)')];

  function updateMessagePrompt() {
    message.placeholder = reason.selectedOptions[0]?.dataset.messagePrompt || '';
  }

  function saveDraft() {
    const fields = draftFields.map(({ name, value }) => [name, value]).filter(([, value]) => value.trim());
    try {
      if (fields.length) sessionStorage.setItem(draftKey, JSON.stringify(Object.fromEntries(fields)));
      else sessionStorage.removeItem(draftKey);
    } catch { /* The form still works without browser storage. */ }
  }

  function restoreDraft(replace = false) {
    let fields;
    try { fields = JSON.parse(sessionStorage.getItem(draftKey)) || {}; }
    catch { return; }

    let restored = false;
    for (const field of draftFields) {
      if (!replace && field.value) continue;
      const value = typeof fields[field.name] === 'string' ? fields[field.name] : '';
      if (field === reason) {
        field.value = [...reason.options].some(option => option.value === value) ? value : '';
      } else {
        field.value = value.slice(0, field.maxLength);
      }
      restored ||= Boolean(field.value);
    }
    if (contactForm.elements.occupation.value || contactForm.elements.company.value) {
      contactForm.querySelector('.contact-form-details').open = true;
    }
    if (restored) report('Draft restored in this tab.', 'restored');
    else if (status.dataset.state === 'restored') report('', '');
  }

  function updateError(field) {
    const error = document.getElementById(`${field.id}-error`);
    const empty = !field.value.trim();
    const invalid = empty || !field.validity.valid;
    if (invalid) {
      error.textContent = empty ? field.dataset.requiredError : field.validity.typeMismatch
        ? 'Enter an email address like name@example.com.' : field.validationMessage;
      field.setAttribute('aria-invalid', 'true');
      field.setAttribute('aria-describedby', error.id);
    } else {
      field.removeAttribute('aria-invalid');
      field.removeAttribute('aria-describedby');
    }
    error.parentElement.setAttribute('aria-hidden', String(!invalid));
    return invalid;
  }

  function report(message, state) {
    if (state) status.dataset.state = state;
    else delete status.dataset.state;
    statusText.textContent = message;
    submitButton.hidden = state === 'sent';
  }

  contactForm.addEventListener('input', event => {
    saveDraft();
    if (event.target.hasAttribute('aria-invalid')) updateError(event.target);
    if (['sent', 'edited', 'restored'].includes(status.dataset.state) || (status.dataset.state === 'validation' && !contactForm.querySelector('[aria-invalid]'))) {
      report('', '');
    }
  });
  contactForm.addEventListener('change', saveDraft);
  reason.addEventListener('change', updateMessagePrompt);
  contactForm.addEventListener('reset', () => queueMicrotask(() => {
    saveDraft();
    updateMessagePrompt();
  }));
  addEventListener('pagehide', saveDraft);
  addEventListener('pageshow', event => {
    if (event.persisted) restoreDraft(true);
    updateMessagePrompt();
  });

  contactForm.addEventListener('submit', async event => {
    event.preventDefault();
    if (submitButton.disabled || submitButton.hidden) return;
    const invalidFields = requiredFields.filter(updateError);
    if (invalidFields.length) {
      invalidFields[0].focus();
      if (!reducedMotion.matches && typeof invalidFields[0].animate === 'function') {
        for (const field of invalidFields) {
          field.animate([
            { translate: '0' }, { translate: '-5px' }, { translate: '4px' },
            { translate: '-3px' }, { translate: '2px' }, { translate: '0' },
          ], { duration: 350, easing: 'ease-out' });
        }
      }
      report('Check the highlighted fields and try again.', 'validation');
      return;
    }

    if (contactForm.hasAttribute('data-delivery-unavailable')) {
      report('Message delivery is being set up. Your message is still here.', 'failure');
      return;
    }

    const data = new FormData(contactForm);
    for (const [name, value] of data) data.set(name, value.trim());
    if (formSubmitUrl) data.set('_subject', data.get('subject'));
    saveDraft();
    submitButton.disabled = true;
    report('Sending your message…', 'sending');
    try {
      const response = await fetch(formSubmitUrl || contactForm.action, {
        method: 'POST', headers: { Accept: 'application/json' }, body: data,
        redirect: 'error', credentials: 'omit', referrerPolicy: 'origin',
        signal: AbortSignal.timeout(formSubmitUrl ? 120000 : 20000),
      });
      const result = await response.json().catch(() => null);
      const accepted = result?.ok === true || result?.status === 'success' || result?.success === true || result?.success === 'true';
      if (response.ok && accepted) {
        const unchanged = [...new FormData(contactForm)].every(([name, value]) => value.trim() === data.get(name));
        if (!unchanged) {
          saveDraft();
          report('Your earlier message was sent. Your edits are here if you want to send another message.', 'edited');
          return;
        }
        contactForm.reset();
        const button = submitButton.getBoundingClientRect();
        report('Message sent.', 'sent');
        if (!reducedMotion.matches && typeof status.animate === 'function' && button.width && button.bottom > 0 && button.top < innerHeight) {
          const destination = status.getBoundingClientRect();
          status.animate([
            { transform: 'translate(' + (button.left - destination.left) + 'px,' + (button.top - destination.top) + 'px) scale(' + (button.width / destination.width) + ',' + (button.height / destination.height) + ')', transformOrigin: 'top left', borderRadius: '.55rem' },
            { transform: 'none', transformOrigin: 'top left' },
          ], { duration: 380, easing: 'cubic-bezier(.2,.7,.2,1)' });
        }
        const focus = document.activeElement;
        if (button.bottom > 0 && button.top < innerHeight
          && (focus === document.body || focus === submitButton)
          && status.getBoundingClientRect().bottom > innerHeight) {
          status.scrollIntoView({ block: 'nearest' });
        }
      } else {
        report(response.status === 429 ? 'Please wait a moment before trying again.' : 'Your message could not be sent. Please try again.', 'failure');
      }
    } catch (error) {
      const message = error.name === 'TimeoutError'
        ? 'Delivery could not be confirmed. Your message is still here.'
        : 'Could not connect. Your message is still here. Please try again.';
      report(message, 'failure');
    } finally {
      submitButton.disabled = false;
    }
  });

  contactForm.noValidate = true;
  restoreDraft();
  updateMessagePrompt();
}
