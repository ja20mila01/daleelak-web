const allServices = window.DALEELAK_SERVICES || [];
const categories = { government:'الخدمات الحكومية', career:'الوظائف والتطوير المهني', tools:'الحاسبات والأدوات', daily:'الحياة اليومية' };
const categoryIcons = { government:'🏛️', career:'✦', tools:'▦', daily:'⌂' };
const grid = document.querySelector('#service-grid');
const status = document.querySelector('#directory-status');
const emptyState = document.querySelector('#empty-state');
const homeSearch = document.querySelector('#search-input');
const homeContent = [...document.querySelectorAll('main > :not(.service-detail-section)')];
const detailView = document.querySelector('#service-detail');
let selectedCategory = 'all';
let searchTerm = '';

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
}
function serviceCard(service) {
  const calculatorTargets = { salary:'salary-calculator', 'gosi-calculator':'gosi-calculator', age:'age-calculator', 'budget-calculator':'budget-calculator' };
  const calculatorId = calculatorTargets[service.id];
  const dailyTargets = { 'age-hijri':'age-hijri', 'date-converter':'date-converter', 'expense-split':'budget-and-split', discount:'discount-calculator', 'savings-goal':'savings', tasks:'daily-tasks' };
  const dailyId = dailyTargets[service.id];
  const url = service.id === 'jobs' ? 'jobs.html' : service.id === 'cv' ? 'cv.html' : calculatorId ? `tools.html#${calculatorId}` : dailyId ? `daily-tools.html#${dailyId}` : `?service=${encodeURIComponent(service.id)}`;
  const action = service.id === 'jobs' ? 'ابحث عن وظيفة' : service.id === 'cv' ? 'أنشئ سيرتك' : calculatorId || dailyId ? 'افتح الأداة' : 'التفاصيل';
  const handler = service.id === 'jobs' || service.id === 'cv' || calculatorId || dailyId ? '' : `data-open-service="${escapeHtml(service.id)}"`;
  return `<article class="service-card"><div class="service-card-top"><span class="service-icon ${service.color || 'teal'}">${service.icon}</span><span class="service-category">${escapeHtml(categories[service.category])}</span></div><h3>${escapeHtml(service.title)}</h3><p>${escapeHtml(service.description)}</p><div class="service-card-bottom"><span>${escapeHtml(service.audience || 'للجميع')}</span><a href="${url}" ${handler}>${action} <span aria-hidden="true">←</span></a></div></article>`;
}
function renderServices() {
  const normalizedQuery = searchTerm.trim().toLocaleLowerCase('ar');
  const matches = allServices.filter(service => {
    const matchesCategory = selectedCategory === 'all' || service.category === selectedCategory;
    const searchable = [service.title,service.description,service.detail,service.audience,categories[service.category],...(service.keywords || [])].join(' ').toLocaleLowerCase('ar');
    const tokens = normalizedQuery.split(/\s+/).filter(Boolean);
    const matchesSearch = !normalizedQuery || searchable.includes(normalizedQuery) || tokens.some(token => searchable.includes(token));
    return matchesCategory && matchesSearch;
  });
  grid.innerHTML = matches.map(serviceCard).join('');
  emptyState.hidden = matches.length > 0;
  status.textContent = matches.length ? `عرض ${matches.length} من ${allServices.length} خدمة وأداة` : '';
  document.querySelectorAll('[data-count]').forEach(el => { const category = el.dataset.count; el.textContent = category === 'all' ? allServices.length : allServices.filter(s => s.category === category).length; });
}
function selectCategory(category, scroll = false) {
  selectedCategory = categories[category] ? category : 'all';
  document.querySelectorAll('.filter-chip').forEach(button => { const active = button.dataset.filter === selectedCategory; button.classList.toggle('selected', active); button.setAttribute('aria-pressed', String(active)); });
  renderServices();
  if (scroll) document.querySelector('#service-directory').scrollIntoView({behavior:'smooth',block:'start'});
}
function showDirectory() {
  homeContent.forEach(section => { section.hidden = false; });
  detailView.hidden = true;
  document.body.classList.remove('detail-mode');
  if (window.location.search.includes('service=')) history.replaceState({}, '', location.pathname + '#service-directory');
}
function showDetail(serviceId, push = false) {
  const service = allServices.find(item => item.id === serviceId);
  if (!service) { showDirectory(); status.textContent = 'لم نعثر على هذه الخدمة. اختر خدمة من الدليل.'; return; }
  homeContent.forEach(section => { section.hidden = true; });
  detailView.hidden = false;
  document.body.classList.add('detail-mode');
  const official = service.officialUrl ? `<a class="official-link" href="${escapeHtml(service.officialUrl)}" target="_blank" rel="noopener noreferrer">زيارة ${escapeHtml(service.officialLabel || 'الموقع الرسمي')} <span aria-hidden="true">↗</span></a>` : service.resources?.length ? '' : '<span class="no-official">لا يوجد رابط رسمي مرتبط بهذه الإرشادات.</span>';
  const resources = Array.isArray(service.resources) && service.resources.length ? `<section class="detail-resources"><h2>روابط وأدوات ذات صلة</h2><ul>${service.resources.map(resource => `<li><a href="${escapeHtml(resource.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(resource.label)}${resource.internal ? '' : ' <span aria-hidden="true">↗</span>'}</a>${resource.description ? `<p>${escapeHtml(resource.description)}</p>` : ''}</li>`).join('')}</ul><p class="resources-note">تفتح الروابط الخارجية مواقع الجهات أو المصادر المذكورة خارج دليلك.</p></section>` : '';
  const governmentNotice = service.category === 'government' && service.officialUrl ? '<p class="official-link-note">يفتح هذا الرابط موقع الجهة الرسمي خارج دليلك. لا يوجد تكامل API حكومي داخل المنصة.</p>' : '';
  detailView.innerHTML = `<div class="detail-hero"><div class="wrap detail-wrap"><a class="back-link" href="#service-directory" data-back-directory>← العودة إلى الخدمات</a><span class="detail-icon ${service.color || 'teal'}">${service.icon}</span><div class="section-kicker"><span></span> ${escapeHtml(categories[service.category])}</div><h1>${escapeHtml(service.title)}</h1><p>${escapeHtml(service.description)}</p></div></div><div class="wrap detail-content"><article class="detail-main"><div class="detail-block"><h2>عن الخدمة</h2><p>${escapeHtml(service.detail)}</p></div><div class="detail-block"><h2>خطوات الاستخدام</h2><ol class="steps-list">${service.steps.map((step,index) => `<li><span>${index + 1}</span><p>${escapeHtml(step)}</p></li>`).join('')}</ol></div>${resources}<div class="detail-note"><span>ⓘ</span><p>تأكد من الشروط والتفاصيل المحدثة في القناة الرسمية قبل تنفيذ أي إجراء.</p></div></article><aside class="detail-aside"><span class="aside-label">معلومات الخدمة</span><h3>${escapeHtml(service.title)}</h3><p>الفئة المستفيدة</p><strong>${escapeHtml(service.audience || 'للجميع')}</strong>${official}${governmentNotice}<a class="all-services-link" href="#service-directory" data-back-directory>استكشف بقية الخدمات <span>←</span></a></aside></div>`;
  if (push) history.pushState({serviceId}, '', `?service=${encodeURIComponent(serviceId)}`);
  window.scrollTo({top:0,behavior:'smooth'});
}

document.querySelector('#search-form').addEventListener('submit', event => {
  event.preventDefault();
  searchTerm = homeSearch.value.trim();
  if (!searchTerm) { document.querySelector('#search-feedback').textContent = 'اكتب كلمة أو موضوعاً للبحث.'; homeSearch.focus(); return; }
  selectedCategory = 'all';
  selectCategory('all');
  document.querySelector('#search-feedback').textContent = '';
  renderServices();
  document.querySelector('#service-directory').scrollIntoView({behavior:'smooth',block:'start'});
});
homeSearch.addEventListener('input', () => { if (!homeSearch.value.trim()) { searchTerm = ''; renderServices(); } });
document.querySelectorAll('.popular-searches [data-query]').forEach(link => link.addEventListener('click', () => { searchTerm = link.dataset.query; homeSearch.value = searchTerm; }));
document.querySelector('#directory-filters').addEventListener('click', event => { const button = event.target.closest('[data-filter]'); if (button) { searchTerm = ''; homeSearch.value = ''; selectCategory(button.dataset.filter); } });
document.querySelectorAll('[data-filter-link]').forEach(link => link.addEventListener('click', () => { searchTerm = ''; homeSearch.value = ''; selectCategory(link.dataset.filterLink); }));
grid.addEventListener('click', event => { const link = event.target.closest('[data-open-service]'); if (link) { event.preventDefault(); showDetail(link.dataset.openService, true); } });
detailView.addEventListener('click', event => { if (event.target.closest('[data-back-directory]')) { event.preventDefault(); history.pushState({}, '', '#service-directory'); showDirectory(); document.querySelector('#service-directory').scrollIntoView({behavior:'smooth'}); } });
document.querySelector('#clear-search').addEventListener('click', () => { searchTerm = ''; homeSearch.value = ''; selectCategory('all'); });
window.addEventListener('popstate', () => { const id = new URLSearchParams(location.search).get('service'); if (id) showDetail(id); else { showDirectory(); } });
const initialId = new URLSearchParams(location.search).get('service');
if (initialId) showDetail(initialId);
renderServices();

document.querySelectorAll('[data-query]').forEach(link => link.addEventListener('click', () => {
  const target = document.querySelector('#search-input');
  if (target) { target.value = link.dataset.query; document.querySelector('#search-form').requestSubmit(); }
}));
const toggle = document.querySelector('.menu-toggle');
const nav = document.querySelector('.main-nav');
toggle.addEventListener('click', () => { const open = toggle.getAttribute('aria-expanded') !== 'true'; toggle.setAttribute('aria-expanded', String(open)); toggle.setAttribute('aria-label', open ? 'إغلاق القائمة' : 'فتح القائمة'); nav.classList.toggle('open', open); });
nav.addEventListener('click', event => { if (event.target.closest('a')) { nav.classList.remove('open'); toggle.setAttribute('aria-expanded', 'false'); toggle.setAttribute('aria-label', 'فتح القائمة'); } });


