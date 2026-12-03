const form = document.querySelector('#jobs-search-form');
const resultsNode = document.querySelector('#jobs-results');
const statusNode = document.querySelector('#jobs-status');
const countNode = document.querySelector('#jobs-count');
const submitButton = form.querySelector('button[type="submit"]');

function textElement(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  element.textContent = text;
  return element;
}

function formatDate(value) {
  if (!value) return 'غير محدد';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return new Intl.DateTimeFormat('ar-SA', { dateStyle: 'medium', timeZone: 'Asia/Riyadh' }).format(date);
}

function renderJobs(jobs) {
  resultsNode.replaceChildren();
  const sortedJobs = [...jobs].sort((a, b) => {
    const aTime = Date.parse(a.publishedAt || '') || 0;
    const bTime = Date.parse(b.publishedAt || '') || 0;
    return bTime - aTime;
  });
  for (const job of sortedJobs) {
    const card = document.createElement('article');
    card.className = 'job-card';
    card.append(textElement('h3', '', job.title || 'وظيفة'));
    card.append(textElement('p', 'job-company', job.company || 'جهة العمل غير محددة'));
    const meta = document.createElement('div');
    meta.className = 'job-meta';
    meta.append(textElement('span', '', `الموقع: ${job.location || 'غير محدد'}`));
    meta.append(textElement('span', '', `تاريخ النشر: ${formatDate(job.publishedAt)}`));
    if (job.publisher) meta.append(textElement('span', 'job-publisher', `المصدر: ${job.publisher}`));
    if (job.remote) meta.append(textElement('span', 'job-publisher', 'عن بُعد'));
    card.append(meta);
    const detailsContent = [job.employmentType, job.experienceLevel, job.requiredExperienceMonths !== null && job.requiredExperienceMonths !== undefined ? `${job.requiredExperienceMonths} شهر خبرة` : '', job.description].filter(Boolean);
    if (detailsContent.length) {
      const details = document.createElement('details');
      details.className = 'job-details';
      details.append(textElement('summary', '', 'تفاصيل الوظيفة'));
      if (job.employmentType) details.append(textElement('p', '', `نوع الدوام: ${job.employmentType}`));
      if (job.experienceLevel) details.append(textElement('p', '', `الخبرة المطلوبة: ${job.experienceLevel}`));
      if (job.requiredExperienceMonths !== null && job.requiredExperienceMonths !== undefined) details.append(textElement('p', '', `أشهر الخبرة المطلوبة: ${job.requiredExperienceMonths}`));
      if (job.description) details.append(textElement('p', 'job-description', job.description));
      card.append(details);
    }
    const apply = document.createElement('a');
    apply.className = 'job-apply';
    if (job.applyUrl) {
      apply.href = job.applyUrl;
      apply.target = '_blank';
      apply.rel = 'noopener noreferrer';
      apply.textContent = 'التقديم أو التفاصيل لدى المصدر ↗';
    } else {
      apply.type = 'button';
      apply.disabled = true;
      apply.textContent = 'لا يتوفر رابط تقديم';
    }
    card.append(apply);
    resultsNode.append(card);
  }
}

form.addEventListener('submit', async event => {
  event.preventDefault();
  const title = form.elements.q.value.trim();
  const specialty = form.elements.specialty.value;
  if ((title && title.length < 2) || (!title && specialty === 'all')) {
    form.elements.q.setCustomValidity(!title ? 'أدخل المسمى الوظيفي أو اختر تخصصاً.' : 'اكتب حرفين على الأقل.');
    form.reportValidity();
    form.elements.q.setCustomValidity('');
    return;
  }
  if (!form.reportValidity()) return;
  const params = new URLSearchParams({ q: title, country: form.elements.country.value, specialty, date_posted: form.elements.date_posted.value, employment_type: form.elements.employment_type.value });
  if (form.elements.location.value.trim()) params.set('location', form.elements.location.value.trim());
  if (form.elements.no_experience.checked) params.set('experience', 'no_experience');
  const searchUrl = new URLSearchParams(params);
  history.replaceState(null, '', `${location.pathname}?${searchUrl}`);
  resultsNode.replaceChildren();
  countNode.textContent = '';
  statusNode.classList.remove('error');
  statusNode.textContent = 'جارٍ جلب الفرص من مصدر الوظائف…';
  submitButton.disabled = true;
  try {
    const response = await fetch(`/api/jobs?${params}`, { headers: { Accept: 'application/json' } });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) {
      const message = payload.message || 'تعذر جلب الوظائف. حاول مرة أخرى.';
      statusNode.classList.add('error');
      statusNode.textContent = message;
      return;
    }
    const jobs = Array.isArray(payload.jobs) ? payload.jobs : [];
    if (!jobs.length) {
      statusNode.textContent = 'لا توجد نتائج مطابقة';
      return;
    }
    renderJobs(jobs);
    countNode.textContent = `${jobs.length} فرصة من المصدر`;
    statusNode.textContent = '';
  } catch {
    statusNode.classList.add('error');
    statusNode.textContent = 'تعذر الاتصال بخدمة البحث. تحقق من اتصالك وحاول مجدداً.';
  } finally {
    submitButton.disabled = false;
  }
});

form.addEventListener('reset', () => {
  setTimeout(() => {
    resultsNode.replaceChildren();
    countNode.textContent = '';
    statusNode.classList.remove('error');
    statusNode.textContent = 'أدخل مسمى وظيفياً أو اختر تخصصاً لعرض الفرص المتاحة.';
    history.replaceState(null, '', location.pathname);
  }, 0);
});

const savedSearch = new URLSearchParams(location.search);
if (savedSearch.has('q') || savedSearch.get('specialty') && savedSearch.get('specialty') !== 'all') {
  form.elements.q.value = savedSearch.get('q') || '';
  form.elements.location.value = savedSearch.get('location') || '';
  form.elements.country.value = savedSearch.get('country') || 'sa';
  form.elements.specialty.value = savedSearch.get('specialty') || 'all';
  form.elements.date_posted.value = savedSearch.get('date_posted') || 'month';
  form.elements.employment_type.value = savedSearch.get('employment_type') || 'all';
  form.elements.no_experience.checked = savedSearch.get('experience') === 'no_experience';
  form.requestSubmit();
}
